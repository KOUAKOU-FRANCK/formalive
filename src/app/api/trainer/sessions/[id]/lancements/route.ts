import type { NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { ownerFilter, requireUser } from "@/lib/auth";
import { parseActivityInput } from "@/lib/activity-input";
import { createActivityFast } from "@/lib/activity-create";
import { dbError, error, json, readJson } from "@/lib/http";
import { isUuid } from "@/lib/owned";
import { notify } from "@/lib/realtime";

/**
 * Lance une activité dans la session (F4.5).
 *  - { activite_id } : activité de la bibliothèque
 *  - { activite: {...} } : activité créée à la volée (enregistrée dans la bibliothèque)
 * L'activité en cours éventuelle est d'abord terminée (une seule à la fois).
 *
 * Performance : session et activité lues en parallèle, activité créée en une requête,
 * soit 3 à 4 allers-retours vers la base au lieu de 13.
 */
export async function POST(req: NextRequest, ctx: RouteContext<"/api/trainer/sessions/[id]/lancements">) {
  const { id } = await ctx.params;
  const { user, err } = await requireUser(req);
  if (err) return err;

  const body = await readJson(req);
  const libraryId = isUuid(body.activite_id) ? body.activite_id : null;
  const [session, libraryActivity] = await Promise.all([
    prisma.sessions.findFirst({ where: { id, ...ownerFilter(user) } }),
    libraryId ? prisma.activites.findUnique({ where: { id: libraryId }, select: { id: true, formation_id: true, formateur_id: true } }) : null,
  ]);
  if (!session) return error("Session introuvable", 404);
  if (session.statut !== "en_cours") return error("Démarrez la session pour lancer une activité", 409);

  let activiteId: string;
  if (libraryId) {
    const a = libraryActivity;
    const allowed = a && (a.formation_id === session.formation_id || (a.formation_id === null && a.formateur_id === session.formateur_id));
    if (!allowed) return error("Activité introuvable", 404);
    activiteId = a.id;
  } else if (body.activite && typeof body.activite === "object") {
    const input = parseActivityInput(body.activite as Record<string, unknown>);
    if (typeof input === "string") return error(input);
    try {
      activiteId = await createActivityFast(input, { formateurId: session.formateur_id, formationId: session.formation_id });
    } catch (e) {
      return dbError(e);
    }
  } else {
    return error("Choisissez une activité");
  }

  try {
    // Une seule activité en cours par session (index ux_lancement_en_cours) : on ferme la précédente
    await prisma.lancements_activite.updateMany({ where: { session_id: id, termine_le: null }, data: { termine_le: new Date() } });
    const lancement = await prisma.lancements_activite.create({
      data: { session_id: id, activite_id: activiteId, diapo_id: session.diapo_courante_id },
    });
    notify(session.code_acces, "tous");
    return json(lancement, { status: 201 });
  } catch (e) {
    return dbError(e);
  }
}
