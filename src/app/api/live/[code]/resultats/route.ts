import type { NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { error, json } from "@/lib/http";
import {
  ACTIVITY_INCLUDE,
  PARTICIPANT_HEADER,
  getParticipant,
  hashToken,
  normalizeCode,
  personalResult,
} from "@/lib/domain";

/**
 * « Mes résultats » : pour chaque activité terminée (ou dont le formateur affiche
 * les résultats), la correction personnelle du participant et la répartition du groupe.
 */
export async function GET(
  req: NextRequest,
  ctx: RouteContext<"/api/live/[code]/resultats">,
) {
  const { code } = await ctx.params;
  // Participant et activités lus en parallèle (la session est retrouvée par son code)
  const [p, lancements] = await Promise.all([
    getParticipant(req, code),
    prisma.lancements_activite.findMany({
      where: {
        // La session exacte du participant (un code peut avoir servi à d'anciennes sessions)
        sessions: {
          code_acces: normalizeCode(code),
          participants: {
            some: {
              jeton_hash: hashToken(req.headers.get(PARTICIPANT_HEADER) ?? ""),
            },
          },
        },
        OR: [{ termine_le: { not: null } }, { resultats_affiches: true }],
      },
      orderBy: { lance_le: "desc" },
      take: 30,
      include: {
        activites: { include: ACTIVITY_INCLUDE },
        reponses: {
          select: {
            question_id: true,
            participant_id: true,
            choix_id: true,
            texte_libre: true,
            valeur_echelle: true,
            est_correcte: true,
          },
        },
      },
    }),
  ]);
  if (!p) return error("Participant inconnu", 401);

  return json(
    lancements
      .filter((l) => l.session_id === p.session_id)
      .map((l) => ({
        lancement_id: l.id,
        type: l.activites.type,
        titre: l.activites.titre,
        lance_le: l.lance_le,
        termine: l.termine_le !== null,
        ...personalResult(
          l.activites.type,
          l.activites.activite_questions,
          l.reponses,
          p.id,
        ),
      })),
  );
}
