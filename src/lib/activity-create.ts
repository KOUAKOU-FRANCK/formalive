import { randomUUID } from "crypto";
import { prisma } from "./db";
import type { ActivityInput } from "./activity-input";

/**
 * Crée une activité avec ses questions et ses choix en UNE seule requête SQL.
 *
 * Pourquoi : la création imbriquée de Prisma envoie une instruction par table et par
 * question, dans une transaction (≈ 10 allers-retours, plus d'1 s vers Supabase).
 * Ici, une requête à CTE insère tout d'un coup ; les clés étrangères et les
 * contraintes de la base sont vérifiées normalement, en fin d'instruction.
 */
export async function createActivityFast(
  input: ActivityInput,
  ctx: { formateurId: string; formationId: string | null; diapoSuggereeId?: string | null },
): Promise<string> {
  const activiteId = randomUUID();
  const questions = input.questions.map((q, i) => ({ id: randomUUID(), ordre: i + 1, enonce: q.enonce }));
  const choix = input.questions.flatMap((q, i) =>
    q.choix.map((c, j) => ({ question_id: questions[i].id, ordre: j + 1, libelle: c.libelle, est_correct: c.est_correct })),
  );

  await prisma.$queryRaw`
    WITH a AS (
      INSERT INTO activites (id, formateur_id, formation_id, type, titre, duree_secondes, resultats_anonymes, diapo_suggeree_id)
      VALUES (${activiteId}::uuid, ${ctx.formateurId}::uuid, ${ctx.formationId}::uuid, ${input.type}::type_activite,
              ${input.titre}, ${input.duree_secondes}::int, ${input.resultats_anonymes}, ${ctx.diapoSuggereeId ?? null}::uuid)
      RETURNING id
    ),
    q AS (
      INSERT INTO activite_questions (id, activite_id, ordre, enonce)
      SELECT (x->>'id')::uuid, ${activiteId}::uuid, (x->>'ordre')::int, x->>'enonce'
      FROM jsonb_array_elements(${JSON.stringify(questions)}::jsonb) AS x
      RETURNING id
    ),
    c AS (
      INSERT INTO activite_choix (question_id, ordre, libelle, est_correct)
      SELECT (x->>'question_id')::uuid, (x->>'ordre')::int, x->>'libelle', (x->>'est_correct')::boolean
      FROM jsonb_array_elements(${JSON.stringify(choix)}::jsonb) AS x
      RETURNING id
    )
    SELECT (SELECT count(*) FROM a)::int AS a, (SELECT count(*) FROM q)::int AS q, (SELECT count(*) FROM c)::int AS c`;
  return activiteId;
}
