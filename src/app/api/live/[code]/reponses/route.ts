import type { NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { dbError, error, int, json, readJson, str } from "@/lib/http";
import { ACTIVITY_INCLUDE, ANSWER_GRACE_MS, getParticipant, normalizeCode } from "@/lib/domain";
import { notify } from "@/lib/realtime";

/**
 * Réponses à l'activité en cours.
 * { lancement_id, reponses: [{ question_id, choix_id | texte_libre | valeur_echelle }] }
 * Un quiz peut être envoyé en une fois ; chaque question n'accepte qu'une réponse.
 *
 * Performance (60 participants répondent en même temps) : participant et activité lus
 * en parallèle, puis une seule insertion pour toutes les questions — 2 allers-retours
 * au lieu de 7. Le trigger de la base calcule est_correcte ligne par ligne, et la
 * contrainte UNIQUE (lancement, question, participant) refuse une seconde réponse.
 */
export async function POST(req: NextRequest, ctx: RouteContext<"/api/live/[code]/reponses">) {
  const { code } = await ctx.params;
  const body = await readJson(req);
  const lancementId = str(body.lancement_id, 50);

  const [p, lancement] = await Promise.all([
    getParticipant(req, code),
    lancementId
      ? prisma.lancements_activite.findFirst({
          where: { id: lancementId, termine_le: null, sessions: { code_acces: normalizeCode(code) } },
          include: { activites: { include: ACTIVITY_INCLUDE } },
        })
      : null,
  ]);
  if (!p) return error("Participant inconnu", 401);
  if (!lancement || lancement.session_id !== p.session_id) return error("Cette activité est terminée", 409);

  const duree = lancement.activites.duree_secondes;
  if (duree && Date.now() > lancement.lance_le.getTime() + duree * 1000 + ANSWER_GRACE_MS) {
    return error("Le temps de réponse est écoulé", 409);
  }

  const type = lancement.activites.type;
  const questions = lancement.activites.activite_questions;
  const raw = Array.isArray(body.reponses) ? body.reponses : [];
  const rows: { question_id: string; choix_id?: string; texte_libre?: string; valeur_echelle?: number }[] = [];
  const seen = new Set<string>();
  for (const r of raw) {
    const o = (r ?? {}) as Record<string, unknown>;
    const q = questions.find((x) => x.id === o.question_id);
    if (!q) return error("Question invalide");
    if (seen.has(q.id)) return error("Une seule réponse par question");
    seen.add(q.id);
    const base = { question_id: q.id };
    if (type === "ouverte") {
      const texte = str(o.texte_libre, 300);
      if (!texte) return error("Votre réponse est vide");
      rows.push({ ...base, texte_libre: texte });
    } else if (type === "auto_evaluation") {
      const v = int(o.valeur_echelle);
      if (!v || v < 1 || v > 5) return error("Choisissez une valeur de 1 à 5");
      rows.push({ ...base, valeur_echelle: v });
    } else {
      const c = q.activite_choix.find((x) => x.id === o.choix_id);
      if (!c) return error("Choix invalide");
      rows.push({ ...base, choix_id: c.id });
    }
  }
  if (!rows.length) return error("Aucune réponse");

  try {
    // Une seule instruction INSERT … SELECT : atomique, sans transaction explicite (1 aller-retour).
    // Le trigger tg_reponse_controle calcule est_correcte pour chaque ligne.
    await prisma.$executeRaw`
      INSERT INTO reponses (lancement_id, question_id, participant_id, choix_id, texte_libre, valeur_echelle)
      SELECT ${lancement.id}::uuid, (x->>'question_id')::uuid, ${p.id}::uuid,
             (x->>'choix_id')::uuid, x->>'texte_libre', (x->>'valeur_echelle')::smallint
      FROM jsonb_array_elements(${JSON.stringify(rows)}::jsonb) AS x`;
  } catch (e) {
    const msg = e instanceof Error ? e.message : "";
    if (/23505|reponses_lancement_id_question_id_participant_id_key|unique/i.test(msg)) {
      return error("Vous avez déjà répondu à cette question", 409);
    }
    return dbError(e);
  }
  notify(p.sessions.code_acces, "formateur");
  return json({ ok: true }, { status: 201 });
}
