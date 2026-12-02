import type { NextRequest } from "next/server";
import type { niveau_comprehension } from "@prisma/client";
import { prisma } from "@/lib/db";
import { error, json, readJson, str } from "@/lib/http";
import { PARTICIPANT_HEADER, currentIndex, hashToken, normalizeCode } from "@/lib/domain";
import { notify } from "@/lib/realtime";

const NIVEAUX: niveau_comprehension[] = ["compris", "a_revoir", "perdu"];

/**
 * Météo de compréhension (F4.4) : dernier avis du participant sur la diapo.
 * Participant, session et diapos lus en une requête (jointures), puis UPSERT :
 * 2 allers-retours au lieu de 3.
 */
export async function POST(req: NextRequest, ctx: RouteContext<"/api/live/[code]/meteo">) {
  const { code } = await ctx.params;
  const token = req.headers.get(PARTICIPANT_HEADER);
  if (!token) return error("Participant inconnu", 401);

  const [p, body] = await Promise.all([
    prisma.participants.findUnique({
      where: { jeton_hash: hashToken(token) },
      include: {
        sessions: {
          include: { formations: { select: { diapos: { orderBy: { ordre: "asc" }, select: { id: true, mesurer_comprehension: true } } } } },
        },
      },
    }),
    readJson(req),
  ]);
  if (!p || p.sessions.code_acces !== normalizeCode(code)) return error("Participant inconnu", 401);
  if (p.sessions.statut !== "en_cours") return error("La session n'est pas en cours", 409);

  const niveau = str(body.niveau, 20) as niveau_comprehension;
  if (!NIVEAUX.includes(niveau)) return error("Niveau invalide");

  const diapos = p.sessions.formations.diapos;
  const idx = currentIndex(diapos, p.sessions.diapo_courante_id);
  const pos = diapos.findIndex((d) => d.id === body.diapo_id);
  if (pos < 0 || pos > idx) return error("Diapo invalide");
  if (!diapos[pos].mesurer_comprehension) return error("La compréhension n'est pas mesurée sur cette diapo");

  const key = { session_id: p.session_id, diapo_id: diapos[pos].id, participant_id: p.id };
  await prisma.meteo_comprehension.upsert({
    where: { session_id_diapo_id_participant_id: key },
    create: { ...key, niveau },
    update: { niveau },
  });
  notify(p.sessions.code_acces, "formateur");
  return json({ ok: true });
}
