import type { NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { error, json, readJson } from "@/lib/http";
import { getParticipant, normalizeCode } from "@/lib/domain";
import { isUuid } from "@/lib/owned";

/** Notes personnelles du participant, par diapo (participant et diapo lus en parallèle) */
export async function PUT(req: NextRequest, ctx: RouteContext<"/api/live/[code]/notes">) {
  const { code } = await ctx.params;
  const body = await readJson(req);
  if (!isUuid(body.diapo_id)) return error("Diapo invalide");

  const [p, diapo] = await Promise.all([
    getParticipant(req, code),
    prisma.diapos.findFirst({
      where: { id: body.diapo_id, formations: { sessions: { some: { code_acces: normalizeCode(code) } } } },
      select: { id: true, formation_id: true },
    }),
  ]);
  if (!p) return error("Participant inconnu", 401);
  if (!diapo || diapo.formation_id !== p.sessions.formation_id) return error("Diapo invalide");

  const texte = typeof body.texte === "string" ? body.texte.slice(0, 5000) : "";
  const key = { participant_id: p.id, diapo_id: diapo.id };
  if (!texte.trim()) {
    await prisma.notes_participant.deleteMany({ where: key });
  } else {
    await prisma.notes_participant.upsert({
      where: { participant_id_diapo_id: key },
      create: { ...key, texte },
      update: { texte },
    });
  }
  return json({ ok: true });
}
