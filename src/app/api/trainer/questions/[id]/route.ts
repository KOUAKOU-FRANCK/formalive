import type { NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { error, json, readJson } from "@/lib/http";
import { notify } from "@/lib/realtime";

/** Marquer une question de la salle comme traitée (ou non) */
export async function PATCH(req: NextRequest, ctx: RouteContext<"/api/trainer/questions/[id]">) {
  const { id } = await ctx.params;
  const { user, err } = await requireUser(req);
  if (err) return err;
  const traitee = Boolean((await readJson(req)).traitee);
  const q = await prisma.questions_salle.findFirst({
    where: { id, ...(user.role === "admin" ? {} : { sessions: { formateur_id: user.id } }) },
    select: { id: true, sessions: { select: { code_acces: true } } },
  });
  if (!q) return error("Question introuvable", 404);
  await prisma.questions_salle.update({
    where: { id },
    data: { traitee, traitee_le: traitee ? new Date() : null },
  });
  notify(q.sessions.code_acces, "tous");
  return json({ ok: true });
}
