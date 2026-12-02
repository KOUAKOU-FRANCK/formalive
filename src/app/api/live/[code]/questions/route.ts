import type { NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { error, json, readJson, str } from "@/lib/http";
import { getParticipant } from "@/lib/domain";
import { notify } from "@/lib/realtime";

/** Question posée à la salle (F4.6), anonyme par défaut */
export async function POST(req: NextRequest, ctx: RouteContext<"/api/live/[code]/questions">) {
  const { code } = await ctx.params;
  const p = await getParticipant(req, code);
  if (!p) return error("Participant inconnu", 401);
  if (p.sessions.statut !== "en_cours") return error("La session n'est pas en cours", 409);

  const body = await readJson(req);
  const texte = str(body.texte, 500);
  if (!texte) return error("La question est vide");

  const q = await prisma.questions_salle.create({
    data: { session_id: p.session_id, participant_id: p.id, texte, anonyme: body.anonyme !== false },
  });
  notify(p.sessions.code_acces, "tous");
  return json({ id: q.id }, { status: 201 });
}
