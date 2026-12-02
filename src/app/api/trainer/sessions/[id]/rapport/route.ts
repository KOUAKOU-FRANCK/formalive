import type { NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { error, json } from "@/lib/http";
import { findOwnedSession } from "@/lib/owned";

/** Convertit les types SQL (bigint, numeric) en nombres pour le JSON */
function plain<T>(rows: T[]): Record<string, unknown>[] {
  return JSON.parse(
    JSON.stringify(rows, function (this: Record<string, unknown>, key, value) {
      const raw = this[key] as unknown;
      if (typeof raw === "bigint") return Number(raw);
      if (raw && typeof raw === "object" && typeof (raw as { toNumber?: unknown }).toNumber === "function") {
        return (raw as { toNumber: () => number }).toNumber();
      }
      return value;
    }),
  );
}

/** Rapport de session (F9), alimenté par les vues de la base */
export async function GET(req: NextRequest, ctx: RouteContext<"/api/trainer/sessions/[id]/rapport">) {
  const { id } = await ctx.params;
  const { user, err } = await requireUser(req);
  if (err) return err;
  if (!(await findOwnedSession(user, id))) return error("Session introuvable", 404);

  const [synthese, meteo, reussite, presence, correction] = await Promise.all([
    prisma.$queryRaw`SELECT * FROM v_synthese_session WHERE session_id = ${id}::uuid`,
    prisma.$queryRaw`SELECT * FROM v_meteo_diapo WHERE session_id = ${id}::uuid ORDER BY numero_diapo`,
    // Ordre chronologique des activités (l'identifiant est un UUID aléatoire, il ne donne aucun ordre)
    prisma.$queryRaw`SELECT v.* FROM v_reussite_question v JOIN lancements_activite l ON l.id = v.lancement_id
                     WHERE v.session_id = ${id}::uuid ORDER BY l.lance_le, v.numero_question`,
    prisma.$queryRaw`SELECT nom, prenom, telephone, structure, connecte_le, ajoute_manuellement FROM v_presence WHERE session_id = ${id}::uuid`,
    // Une question sans bonne réponse définie (sondage) n'a pas de taux de réussite
    prisma.$queryRaw<{ lancement_id: string; numero_question: number; a_bonne_reponse: boolean | null }[]>`
      SELECT l.id AS lancement_id, q.ordre AS numero_question, bool_or(c.est_correct) AS a_bonne_reponse
      FROM lancements_activite l
      JOIN activite_questions q ON q.activite_id = l.activite_id
      LEFT JOIN activite_choix c ON c.question_id = q.id
      WHERE l.session_id = ${id}::uuid
      GROUP BY l.id, q.ordre`,
  ]);

  const graded = new Set(
    correction.filter((c) => c.a_bonne_reponse).map((c) => `${c.lancement_id}:${c.numero_question}`),
  );

  return json({
    synthese: plain(synthese as object[])[0] ?? null,
    meteo: plain(meteo as object[]),
    reussite: plain(reussite as object[]).map((r) => ({
      ...r,
      pct_reussite: graded.has(`${r.lancement_id}:${r.numero_question}`) ? r.pct_reussite : null,
    })),
    presence: plain(presence as object[]),
  });
}
