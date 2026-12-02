import type { NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { dbError, error, json, optStr, readJson } from "@/lib/http";
import { findOwnedFormation, isUuid } from "@/lib/owned";

/** Ajoute une diapo à la fin (ou après la diapo `apres_ordre`) */
export async function POST(req: NextRequest, ctx: RouteContext<"/api/formations/[id]/diapos">) {
  const { id } = await ctx.params;
  const { user, err } = await requireUser(req);
  if (err) return err;
  if (!(await findOwnedFormation(user, id))) return error("Formation introuvable", 404);

  const body = await readJson(req);
  const titre = optStr(body.titre, 255);
  const contenu = optStr(body.contenu, 5000);
  const image_url = optStr(body.image_url, 2000);
  const type = body.type === "importee" ? "importee" : "creee";
  if (type === "importee" && !image_url) return error("Une diapo importée doit avoir une image");
  if (type === "creee" && !titre && !contenu && !image_url) {
    return error("Une diapo doit avoir un titre, un contenu ou une image");
  }

  try {
    const diapo = await prisma.$transaction(async (tx) => {
      const last = await tx.diapos.aggregate({ where: { formation_id: id }, _max: { ordre: true } });
      const max = last._max.ordre ?? 0;
      const after = Number(body.apres_ordre);
      let ordre = max + 1;
      if (Number.isInteger(after) && after >= 0 && after < max) {
        ordre = after + 1;
        // Contrainte (formation_id, ordre) différée : on peut décaler librement dans la transaction
        const later = await tx.diapos.findMany({
          where: { formation_id: id, ordre: { gte: ordre } },
          orderBy: { ordre: "desc" },
          select: { id: true, ordre: true },
        });
        for (const d of later) await tx.diapos.update({ where: { id: d.id }, data: { ordre: d.ordre + 1 } });
      }
      return tx.diapos.create({
        data: {
          formation_id: id,
          ordre,
          type,
          titre,
          contenu,
          image_url,
          notes_formateur: optStr(body.notes_formateur, 5000),
          mesurer_comprehension: body.mesurer_comprehension !== false,
          module_id: isUuid(body.module_id) ? body.module_id : null,
        },
      });
    });
    await prisma.formations.update({ where: { id }, data: { maj_le: new Date() } });
    return json(diapo, { status: 201 });
  } catch (e) {
    return dbError(e);
  }
}

/** Réordonne toutes les diapos : { ids: [...] } dans le nouvel ordre */
export async function PUT(req: NextRequest, ctx: RouteContext<"/api/formations/[id]/diapos">) {
  const { id } = await ctx.params;
  const { user, err } = await requireUser(req);
  if (err) return err;
  if (!(await findOwnedFormation(user, id))) return error("Formation introuvable", 404);

  const body = await readJson(req);
  const ids = Array.isArray(body.ids) ? body.ids.filter(isUuid) : [];
  const existing = await prisma.diapos.findMany({ where: { formation_id: id }, select: { id: true } });
  if (ids.length !== existing.length || !existing.every((d) => ids.includes(d.id))) {
    return error("La liste des diapos ne correspond pas à la formation");
  }
  await prisma.$transaction(
    ids.map((did, i) => prisma.diapos.update({ where: { id: did }, data: { ordre: i + 1 } })),
  );
  return json({ ok: true });
}
