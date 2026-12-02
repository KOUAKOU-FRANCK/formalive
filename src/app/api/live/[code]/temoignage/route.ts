import type { NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { dbError, error, int, json, optStr, readJson } from "@/lib/http";
import { getParticipant } from "@/lib/domain";
import { notify } from "@/lib/realtime";
import { invalidatePublicTestimonials } from "@/lib/public-testimonials";

const note = (v: unknown) => {
  const n = int(v);
  return n && n >= 1 && n <= 5 ? n : null;
};

/** Témoignage de fin de session (F7) */
export async function POST(req: NextRequest, ctx: RouteContext<"/api/live/[code]/temoignage">) {
  const { code } = await ctx.params;
  const p = await getParticipant(req, code);
  if (!p) return error("Participant inconnu", 401);
  if (p.sessions.statut === "annulee") return error("Cette session a été annulée", 409);

  const body = await readJson(req);
  const note_globale = note(body.note_globale);
  if (!note_globale) return error("Choisissez une note entre 1 et 5");

  const consentement = Boolean(body.consentement_publication);
  const data = {
    note_globale,
    note_contenu: note(body.note_contenu),
    note_animation: note(body.note_animation),
    note_organisation: note(body.note_organisation),
    ce_que_je_retiens: optStr(body.ce_que_je_retiens, 1000),
    ce_que_je_vais_appliquer: optStr(body.ce_que_je_vais_appliquer, 1000),
    consentement_publication: consentement,
    // Le nom n'est jamais affiché sans accord de publication (ck_nom_consenti)
    afficher_nom: consentement && Boolean(body.afficher_nom),
  };

  try {
    await prisma.temoignages.upsert({
      where: { participant_id: p.id },
      create: { ...data, session_id: p.session_id, participant_id: p.id },
      // Toute modification repasse le témoignage en attente de validation
      update: {
        ...data,
        statut_moderation: "a_valider",
        mis_en_avant: false,
        modere_par: null,
        modere_le: null,
        envoye_le: new Date(),
      },
    });
  } catch (e) {
    return dbError(e);
  }
  notify(p.sessions.code_acces, "formateur");
  invalidatePublicTestimonials();
  return json({ ok: true });
}
