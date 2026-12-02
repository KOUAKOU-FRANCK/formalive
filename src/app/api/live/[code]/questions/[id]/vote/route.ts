import type { NextRequest } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { error, json } from "@/lib/http";
import { getParticipant, normalizeCode } from "@/lib/domain";
import { notify } from "@/lib/realtime";

/**
 * Ajoute ou retire le vote « moi aussi » du participant sur une question.
 * Participant et question lus en parallèle ; le retrait se tente directement
 * (2 à 3 allers-retours au lieu de 4).
 */
export async function POST(req: NextRequest, ctx: RouteContext<"/api/live/[code]/questions/[id]/vote">) {
  const { code, id } = await ctx.params;
  const [p, q] = await Promise.all([
    getParticipant(req, code),
    prisma.questions_salle.findFirst({
      where: { id, sessions: { code_acces: normalizeCode(code) } },
      select: { id: true, session_id: true, participant_id: true },
    }),
  ]);
  if (!p) return error("Participant inconnu", 401);
  if (!q || q.session_id !== p.session_id) return error("Question introuvable", 404);
  if (q.participant_id === p.id) return error("Vous ne pouvez pas voter pour votre propre question");

  const key = { question_id: id, participant_id: p.id };
  const { count } = await prisma.votes_questions.deleteMany({ where: key });
  if (count) {
    notify(p.sessions.code_acces, "tous");
    return json({ vote: false });
  }
  try {
    await prisma.votes_questions.create({ data: key });
  } catch (e) {
    // Double clic : le vote existe déjà
    if (!(e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002")) throw e;
  }
  notify(p.sessions.code_acces, "tous");
  return json({ vote: true });
}
