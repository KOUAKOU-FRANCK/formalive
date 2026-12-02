import type { NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { parseActivityInput, questionsCreate } from "@/lib/activity-input";
import { ACTIVITY_INCLUDE } from "@/lib/domain";
import { dbError, error, json, readJson } from "@/lib/http";
import { findOwnedActivite, isUuid } from "@/lib/owned";

export async function PATCH(req: NextRequest, ctx: RouteContext<"/api/activites/[id]">) {
  const { id } = await ctx.params;
  const { user, err } = await requireUser(req);
  if (err) return err;
  const activite = await findOwnedActivite(user, id);
  if (!activite) return error("Activité introuvable", 404);

  const launched = await prisma.lancements_activite.count({ where: { activite_id: id } });
  if (launched > 0) {
    return error("Cette activité a déjà été lancée : ses résultats seraient perdus. Créez-en une nouvelle.", 409);
  }

  const body = await readJson(req);
  const input = parseActivityInput({ ...body, type: activite.type });
  if (typeof input === "string") return error(input);

  const diapoId =
    isUuid(body.diapo_suggeree_id) && activite.formation_id
      ? (await prisma.diapos.findFirst({
          where: { id: body.diapo_suggeree_id, formation_id: activite.formation_id },
        }))?.id ?? null
      : null;

  const updated = await prisma.$transaction(async (tx) => {
    await tx.activite_questions.deleteMany({ where: { activite_id: id } });
    return tx.activites.update({
      where: { id },
      data: {
        type: input.type,
        titre: input.titre,
        duree_secondes: input.duree_secondes,
        resultats_anonymes: input.resultats_anonymes,
        diapo_suggeree_id: diapoId,
        activite_questions: questionsCreate(input.questions),
      },
      include: ACTIVITY_INCLUDE,
    });
  });
  return json(updated);
}

export async function DELETE(req: NextRequest, ctx: RouteContext<"/api/activites/[id]">) {
  const { id } = await ctx.params;
  const { user, err } = await requireUser(req);
  if (err) return err;
  if (!(await findOwnedActivite(user, id))) return error("Activité introuvable", 404);
  const launched = await prisma.lancements_activite.count({ where: { activite_id: id } });
  if (launched > 0) return error("Cette activité a été lancée en session : elle est conservée pour le rapport.", 409);
  try {
    await prisma.activites.delete({ where: { id } });
    return json({ ok: true });
  } catch (e) {
    return dbError(e);
  }
}
