import type { NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { error, json, readJson, str } from "@/lib/http";
import { findOwnedFormation } from "@/lib/owned";

export async function POST(req: NextRequest, ctx: RouteContext<"/api/formations/[id]/modules">) {
  const { id } = await ctx.params;
  const { user, err } = await requireUser(req);
  if (err) return err;
  if (!(await findOwnedFormation(user, id))) return error("Formation introuvable", 404);
  const body = await readJson(req);
  const titre = str(body.titre, 200);
  if (!titre) return error("Le titre du module est requis");
  const last = await prisma.modules.aggregate({ where: { formation_id: id }, _max: { ordre: true } });
  const m = await prisma.modules.create({
    data: { formation_id: id, titre, ordre: (last._max.ordre ?? 0) + 1 },
  });
  return json(m, { status: 201 });
}
