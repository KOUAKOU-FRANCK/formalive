import type { NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { parseActivityInput } from "@/lib/activity-input";
import { createActivityFast } from "@/lib/activity-create";
import { error, json, readJson } from "@/lib/http";
import { findOwnedFormation, isUuid } from "@/lib/owned";

/** Ajoute une activité à la bibliothèque de la formation */
export async function POST(req: NextRequest, ctx: RouteContext<"/api/formations/[id]/activites">) {
  const { id } = await ctx.params;
  const { user, err } = await requireUser(req);
  if (err) return err;
  const body = await readJson(req);
  const input = parseActivityInput(body);
  if (typeof input === "string") return error(input);

  // Formation et diapo suggérée lues en parallèle
  const [formation, diapo] = await Promise.all([
    findOwnedFormation(user, id),
    isUuid(body.diapo_suggeree_id)
      ? prisma.diapos.findFirst({ where: { id: body.diapo_suggeree_id, formation_id: id }, select: { id: true } })
      : null,
  ]);
  if (!formation) return error("Formation introuvable", 404);

  // Une seule requête SQL pour l'activité, ses questions et ses choix
  const activiteId = await createActivityFast(input, {
    formateurId: user.id,
    formationId: id,
    diapoSuggereeId: diapo?.id ?? null,
  });
  const activite = { id: activiteId, type: input.type, titre: input.titre };
  return json(activite, { status: 201 });
}
