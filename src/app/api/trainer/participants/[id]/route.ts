import type { NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { error, json } from "@/lib/http";
import { notify } from "@/lib/realtime";
import { invalidatePublicTestimonials } from "@/lib/public-testimonials";

/** Droit de suppression (loi n° 2013-450) : efface toutes les données du participant */
export async function DELETE(req: NextRequest, ctx: RouteContext<"/api/trainer/participants/[id]">) {
  const { id } = await ctx.params;
  const { user, err } = await requireUser(req);
  if (err) return err;
  const p = await prisma.participants.findFirst({
    where: { id, ...(user.role === "admin" ? {} : { sessions: { formateur_id: user.id } }) },
    select: { id: true, sessions: { select: { code_acces: true } } },
  });
  if (!p) return error("Participant introuvable", 404);
  await prisma.$executeRaw`SELECT fn_supprimer_participant(${p.id}::uuid)`;
  invalidatePublicTestimonials();
  notify(p.sessions.code_acces, "tous");
  return json({ ok: true });
}
