import type { NextRequest } from "next/server";
import type { statut_moderation } from "@prisma/client";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { dbError, error, json, readJson } from "@/lib/http";
import { notify } from "@/lib/realtime";
import { invalidatePublicTestimonials } from "@/lib/public-testimonials";

const STATUTS: statut_moderation[] = ["a_valider", "valide", "masque"];

/**
 * Modération (F7) : { statut_moderation?, mis_en_avant? }
 * La base refuse de valider un témoignage sans consentement (ck_publication_consentie).
 */
export async function PATCH(req: NextRequest, ctx: RouteContext<"/api/trainer/temoignages/[id]">) {
  const { id } = await ctx.params;
  const { user, err } = await requireUser(req);
  if (err) return err;
  const t = await prisma.temoignages.findFirst({
    where: { id, ...(user.role === "admin" ? {} : { sessions: { formateur_id: user.id } }) },
    include: { sessions: { select: { code_acces: true } } },
  });
  if (!t) return error("Témoignage introuvable", 404);

  const body = await readJson(req);
  const data: { statut_moderation?: statut_moderation; mis_en_avant?: boolean; modere_par: string; modere_le: Date } = {
    modere_par: user.id,
    modere_le: new Date(),
  };
  if (body.statut_moderation !== undefined) {
    if (!STATUTS.includes(body.statut_moderation as statut_moderation)) return error("Statut invalide");
    data.statut_moderation = body.statut_moderation as statut_moderation;
    if (data.statut_moderation !== "valide") data.mis_en_avant = false;
  }
  if (body.mis_en_avant !== undefined) data.mis_en_avant = Boolean(body.mis_en_avant);

  try {
    const updated = await prisma.temoignages.update({ where: { id }, data });
    invalidatePublicTestimonials();
    notify(t.sessions.code_acces, "formateur");
    return json(updated);
  } catch (e) {
    return dbError(e);
  }
}
