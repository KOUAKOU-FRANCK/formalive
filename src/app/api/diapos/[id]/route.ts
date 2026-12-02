import type { NextRequest } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { Layout, extractText } from "@/lib/layout";
import { requireUser } from "@/lib/auth";
import { dbError, error, json, optStr, readJson } from "@/lib/http";
import { findOwnedDiapo, isUuid } from "@/lib/owned";

export async function PATCH(req: NextRequest, ctx: RouteContext<"/api/diapos/[id]">) {
  const { id } = await ctx.params;
  const { user, err } = await requireUser(req);
  if (err) return err;
  if (!(await findOwnedDiapo(user, id))) return error("Diapo introuvable", 404);

  const body = await readJson(req);
  const data: Record<string, unknown> = {};
  if (body.titre !== undefined) data.titre = optStr(body.titre, 255);
  if (body.contenu !== undefined) data.contenu = optStr(body.contenu, 5000);
  if (body.image_url !== undefined) data.image_url = optStr(body.image_url, 2000);
  if (body.notes_formateur !== undefined) data.notes_formateur = optStr(body.notes_formateur, 5000);
  if (body.mesurer_comprehension !== undefined) data.mesurer_comprehension = Boolean(body.mesurer_comprehension);
  if (body.module_id !== undefined) data.module_id = isUuid(body.module_id) ? body.module_id : null;

  // Mise en page libre (éditeur) : validée, et le texte extrait tient à jour titre / contenu / image
  if (body.mise_en_page !== undefined) {
    if (body.mise_en_page === null) {
      data.mise_en_page = Prisma.DbNull; // retour à l'affichage automatique
    } else {
      const parsed = Layout.safeParse(body.mise_en_page);
      if (!parsed.success) return error(`Mise en page invalide : ${parsed.error.issues[0]?.message ?? "format inconnu"}`);
      const t = extractText(parsed.data);
      data.mise_en_page = parsed.data;
      data.type = "creee";
      data.titre = t.titre;
      data.contenu = t.contenu;
      data.image_url = t.image;
      if (!t.titre && !t.contenu && !t.image) data.titre = "Diapo";
    }
  }

  try {
    return json(await prisma.diapos.update({ where: { id }, data }));
  } catch (e) {
    return dbError(e);
  }
}

export async function DELETE(req: NextRequest, ctx: RouteContext<"/api/diapos/[id]">) {
  const { id } = await ctx.params;
  const { user, err } = await requireUser(req);
  if (err) return err;
  const diapo = await findOwnedDiapo(user, id);
  if (!diapo) return error("Diapo introuvable", 404);

  const count = await prisma.diapos.count({ where: { formation_id: diapo.formation_id } });
  if (count <= 1) return error("Une formation doit garder au moins une diapo");
  const used = await prisma.meteo_comprehension.count({ where: { diapo_id: id } });
  if (used > 0) {
    return error(
      "Cette diapo a déjà été utilisée en session (avis de compréhension enregistrés). Dupliquez la formation pour la modifier.",
      409,
    );
  }

  await prisma.$transaction(async (tx) => {
    await tx.diapos.delete({ where: { id } });
    const later = await tx.diapos.findMany({
      where: { formation_id: diapo.formation_id, ordre: { gt: diapo.ordre } },
      orderBy: { ordre: "asc" },
      select: { id: true, ordre: true },
    });
    for (const d of later) await tx.diapos.update({ where: { id: d.id }, data: { ordre: d.ordre - 1 } });
  });
  return json({ ok: true });
}
