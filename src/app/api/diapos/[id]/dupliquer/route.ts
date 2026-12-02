import type { NextRequest } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { newId } from "@/lib/layout";
import { dbError, error, json } from "@/lib/http";
import { findOwnedDiapo } from "@/lib/owned";

/** Duplique une diapo juste après elle (comme « Dupliquer la diapositive » dans PowerPoint) */
export async function POST(req: NextRequest, ctx: RouteContext<"/api/diapos/[id]/dupliquer">) {
  const { id } = await ctx.params;
  const { user, err } = await requireUser(req);
  if (err) return err;
  const d = await findOwnedDiapo(user, id);
  if (!d) return error("Diapo introuvable", 404);

  // Nouveaux identifiants d'éléments pour que les deux diapos restent indépendantes
  const layout =
    d.mise_en_page && typeof d.mise_en_page === "object"
      ? {
          ...(d.mise_en_page as Record<string, unknown>),
          elements: ((d.mise_en_page as { elements?: Record<string, unknown>[] }).elements ?? []).map((e) => ({ ...e, id: newId() })),
        }
      : null;

  try {
    const copy = await prisma.$transaction(async (tx) => {
      const later = await tx.diapos.findMany({
        where: { formation_id: d.formation_id, ordre: { gt: d.ordre } },
        orderBy: { ordre: "desc" },
        select: { id: true, ordre: true },
      });
      // Contrainte (formation_id, ordre) différée : décalage libre dans la transaction
      for (const x of later) await tx.diapos.update({ where: { id: x.id }, data: { ordre: x.ordre + 1 } });
      return tx.diapos.create({
        data: {
          formation_id: d.formation_id,
          module_id: d.module_id,
          ordre: d.ordre + 1,
          type: d.type,
          image_url: d.image_url,
          titre: d.titre,
          contenu: d.contenu,
          notes_formateur: d.notes_formateur,
          notes_presentateur: d.notes_presentateur,
          mesurer_comprehension: d.mesurer_comprehension,
          mise_en_page: layout ? (layout as Prisma.InputJsonValue) : Prisma.DbNull,
        },
      });
    });
    return json(copy, { status: 201 });
  } catch (e) {
    return dbError(e);
  }
}
