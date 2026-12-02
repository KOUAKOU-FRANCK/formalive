import type { NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { ownerFilter, requireUser } from "@/lib/auth";
import { currentIndex } from "@/lib/domain";
import { dbError, error, int, json, optStr, readJson, str } from "@/lib/http";
import { findOwnedSession } from "@/lib/owned";
import { trainerSessionState } from "@/lib/trainer-state";
import { notify } from "@/lib/realtime";

export async function GET(req: NextRequest, ctx: RouteContext<"/api/trainer/sessions/[id]">) {
  const { id } = await ctx.params;
  const { user, err } = await requireUser(req);
  if (err) return err;
  if (!(await findOwnedSession(user, id))) return error("Session introuvable", 404);
  return json(await trainerSessionState(id));
}

/**
 * Pilotage : { action }
 *  demarrer | suivante | precedente | aller (index) | terminer | annuler | parametres
 */
export async function POST(req: NextRequest, ctx: RouteContext<"/api/trainer/sessions/[id]">) {
  const { id } = await ctx.params;
  const { user, err } = await requireUser(req);
  if (err) return err;
  // Session et liste des diapos en une requête (jointure)
  const [owned, body] = await Promise.all([
    prisma.sessions.findFirst({
      where: { id, ...ownerFilter(user) },
      include: { formations: { select: { diapos: { orderBy: { ordre: "asc" }, select: { id: true } } } } },
    }),
    readJson(req),
  ]);
  if (!owned) return error("Session introuvable", 404);
  const { formations, ...session } = owned;
  const diapos = formations.diapos;

  const action = str(body.action, 30);
  const closed = session.statut === "terminee" || session.statut === "annulee";
  if (closed) return error("Cette session est clôturée", 409);

  const idx = currentIndex(diapos, session.diapo_courante_id);
  const goTo = (i: number) => ({
    diapo_courante_id: diapos[Math.max(0, Math.min(diapos.length - 1, i))]?.id ?? null,
  });

  let data: Record<string, unknown>;
  switch (action) {
    case "demarrer": {
      if (session.statut === "en_cours") return error("La session est déjà en cours", 409);
      const live = await prisma.sessions.findFirst({
        where: { formateur_id: session.formateur_id, statut: "en_cours", NOT: { id } },
      });
      if (live) return error(`Terminez d'abord la session en cours (code ${live.code_acces})`, 409);
      data = { statut: "en_cours", demarree_le: new Date(), ...(session.diapo_courante_id ? {} : goTo(0)) };
      break;
    }
    case "suivante":
      data = goTo(idx + 1);
      break;
    case "precedente":
      data = goTo(idx - 1);
      break;
    case "aller": {
      const i = int(body.index);
      if (i === null) return error("Index de diapo invalide");
      data = goTo(i);
      break;
    }
    case "terminer":
      if (session.statut !== "en_cours") return error("La session n'est pas en cours", 409);
      await prisma.lancements_activite.updateMany({
        where: { session_id: id, termine_le: null },
        data: { termine_le: new Date() },
      });
      data = { statut: "terminee", terminee_le: new Date() };
      break;
    case "annuler":
      if (session.statut !== "planifiee") return error("Seule une session planifiée peut être annulée", 409);
      data = { statut: "annulee" };
      break;
    case "parametres": {
      data = {};
      const seuil = int(body.seuil_alerte_perdu);
      if (seuil !== null) {
        if (seuil < 1 || seuil > 100) return error("Le seuil doit être compris entre 1 et 100 %");
        data.seuil_alerte_perdu = seuil;
      }
      const max = int(body.max_participants);
      if (max !== null) {
        if (max < 1) return error("Nombre maximum de participants invalide");
        data.max_participants = max;
      }
      if (body.titre_groupe !== undefined) data.titre_groupe = optStr(body.titre_groupe, 200);
      if (body.lieu !== undefined) data.lieu = optStr(body.lieu, 200);
      if (body.date_prevue !== undefined) {
        const d = body.date_prevue ? new Date(String(body.date_prevue)) : null;
        data.date_prevue = d && !isNaN(+d) ? d : null;
      }
      break;
    }
    default:
      return error("Action inconnue");
  }

  try {
    await prisma.sessions.update({ where: { id }, data });
  } catch (e) {
    return dbError(e);
  }
  notify(session.code_acces, "tous");
  return json(await trainerSessionState(id));
}
