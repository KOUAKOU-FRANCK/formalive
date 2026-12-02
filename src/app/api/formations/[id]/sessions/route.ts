import type { NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { generateSessionCode } from "@/lib/domain";
import { dbError, error, int, json, optStr, readJson } from "@/lib/http";
import { findOwnedFormation } from "@/lib/owned";

/** Planifie une session (F1.4) ; `demarrer: true` la lance immédiatement */
export async function POST(req: NextRequest, ctx: RouteContext<"/api/formations/[id]/sessions">) {
  const { id } = await ctx.params;
  const { user, err } = await requireUser(req);
  if (err) return err;
  const formation = await findOwnedFormation(user, id);
  if (!formation) return error("Formation introuvable", 404);
  if (formation.statut === "archivee") return error("Cette formation est archivée");

  const body = await readJson(req);
  const seuil = int(body.seuil_alerte_perdu);
  const max = int(body.max_participants);
  const date = typeof body.date_prevue === "string" && body.date_prevue ? new Date(body.date_prevue) : null;
  const demarrer = body.demarrer === true;

  if (demarrer) {
    const live = await prisma.sessions.findFirst({
      where: { formateur_id: formation.formateur_id, statut: "en_cours" },
    });
    if (live) return error(`Terminez d'abord la session en cours (code ${live.code_acces})`, 409);
  }

  const first = await prisma.diapos.findFirst({ where: { formation_id: id }, orderBy: { ordre: "asc" } });

  try {
    const session = await prisma.sessions.create({
      data: {
        formation_id: id,
        formateur_id: formation.formateur_id,
        code_acces: await generateSessionCode(),
        titre_groupe: optStr(body.titre_groupe, 200),
        lieu: optStr(body.lieu, 200),
        date_prevue: date && !isNaN(+date) ? date : null,
        seuil_alerte_perdu: seuil && seuil >= 1 && seuil <= 100 ? seuil : 30,
        max_participants: max && max > 0 ? Math.min(max, 1000) : 60,
        diapo_courante_id: first?.id ?? null,
        ...(demarrer ? { statut: "en_cours" as const, demarree_le: new Date() } : {}),
      },
    });
    return json(session, { status: 201 });
  } catch (e) {
    return dbError(e);
  }
}
