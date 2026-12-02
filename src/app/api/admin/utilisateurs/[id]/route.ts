import type { NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { forgetUser, requireUser } from "@/lib/auth";
import { error, json, readJson } from "@/lib/http";

/** Activer / désactiver un compte */
export async function PATCH(req: NextRequest, ctx: RouteContext<"/api/admin/utilisateurs/[id]">) {
  const { id } = await ctx.params;
  const { user, err } = await requireUser(req);
  if (err) return err;
  if (user.role !== "admin") return error("Réservé aux administrateurs", 403);
  if (id === user.id) return error("Vous ne pouvez pas désactiver votre propre compte");
  const body = await readJson(req);
  const u = await prisma.utilisateurs.update({
    where: { id },
    data: { actif: Boolean(body.actif) },
    select: { id: true, actif: true },
  });
  forgetUser(id);
  return json(u);
}
