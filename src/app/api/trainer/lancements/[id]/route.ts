import type { NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { error, json, readJson, str } from "@/lib/http";
import { notify } from "@/lib/realtime";

/** { action: "terminer" | "afficher_resultats" | "masquer_resultats" } */
export async function PATCH(req: NextRequest, ctx: RouteContext<"/api/trainer/lancements/[id]">) {
  const { id } = await ctx.params;
  const { user, err } = await requireUser(req);
  if (err) return err;
  const lancement = await prisma.lancements_activite.findFirst({
    where: { id, ...(user.role === "admin" ? {} : { sessions: { formateur_id: user.id } }) },
    include: { sessions: { select: { code_acces: true } } },
  });
  if (!lancement) return error("Activité introuvable", 404);

  const action = str((await readJson(req)).action, 30);
  let data: { termine_le?: Date; resultats_affiches?: boolean };
  if (action === "terminer") {
    if (lancement.termine_le) return json({ ok: true });
    data = { termine_le: new Date() };
  } else if (action === "afficher_resultats") {
    data = { resultats_affiches: true };
  } else if (action === "masquer_resultats") {
    data = { resultats_affiches: false };
  } else {
    return error("Action inconnue");
  }
  const updated = await prisma.lancements_activite.update({ where: { id }, data });
  notify(lancement.sessions.code_acces, "tous");
  return json(updated);
}
