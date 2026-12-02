import type { type_activite } from "@prisma/client";
import { int, str } from "./http";

export const ACTIVITY_TYPES: type_activite[] = ["flash", "vrai_faux", "quiz", "ouverte", "auto_evaluation"];

type ChoixIn = { libelle: string; est_correct: boolean };
type QuestionIn = { enonce: string; choix: ChoixIn[] };

export type ActivityInput = {
  type: type_activite;
  titre: string;
  duree_secondes: number | null;
  resultats_anonymes: boolean;
  questions: QuestionIn[];
};

/**
 * Valide le contenu d'une activité :
 * - flash : 1 question, 2 à 6 choix (bonne réponse facultative)
 * - vrai_faux : 1 question, choix « Vrai » / « Faux » (bonne réponse facultative)
 * - quiz : 1 à 20 questions, 2 à 6 choix chacune, exactement une bonne réponse
 * - ouverte / auto_evaluation : 1 question, pas de choix
 */
export function parseActivityInput(body: Record<string, unknown>): ActivityInput | string {
  const type = str(body.type, 30) as type_activite;
  if (!ACTIVITY_TYPES.includes(type)) return "Type d'activité invalide";

  const rawQuestions = Array.isArray(body.questions) ? body.questions : [];
  const questions: QuestionIn[] = [];
  for (const rq of rawQuestions.slice(0, 20)) {
    const q = (rq ?? {}) as Record<string, unknown>;
    const enonce = str(q.enonce, 1000);
    if (!enonce) continue;
    const rawChoix = Array.isArray(q.choix) ? q.choix : [];
    const choix = rawChoix
      .map((c) => {
        const o = (c ?? {}) as Record<string, unknown>;
        return { libelle: str(o.libelle, 255), est_correct: Boolean(o.est_correct) };
      })
      .filter((c) => c.libelle)
      .slice(0, 6);
    questions.push({ enonce, choix });
  }
  if (!questions.length) return "Saisissez la question";

  if (type !== "quiz" && questions.length > 1) questions.length = 1;

  if (type === "vrai_faux") {
    const correct = questions[0].choix.findIndex((c) => c.est_correct);
    questions[0].choix = [
      { libelle: "Vrai", est_correct: correct === 0 },
      { libelle: "Faux", est_correct: correct === 1 },
    ];
  } else if (type === "ouverte" || type === "auto_evaluation") {
    questions[0].choix = [];
  } else {
    for (const [i, q] of questions.entries()) {
      const label = questions.length > 1 ? ` (question ${i + 1})` : "";
      if (q.choix.length < 2) return `Ajoutez au moins deux réponses${label}`;
      const nbCorrect = q.choix.filter((c) => c.est_correct).length;
      if (type === "quiz" && nbCorrect !== 1) return `Indiquez une bonne réponse${label}`;
      if (nbCorrect > 1) return `Une seule bonne réponse possible${label}`;
    }
  }

  const titre = str(body.titre, 255) || questions[0].enonce.slice(0, 255);
  const d = int(body.duree_secondes);
  return {
    type,
    titre,
    duree_secondes: d && d > 0 ? Math.min(d, 3600) : null,
    resultats_anonymes: body.resultats_anonymes !== false,
    questions,
  };
}

export function questionsCreate(questions: QuestionIn[]) {
  return {
    create: questions.map((q, i) => ({
      ordre: i + 1,
      enonce: q.enonce,
      activite_choix: {
        create: q.choix.map((c, j) => ({ ordre: j + 1, libelle: c.libelle, est_correct: c.est_correct })),
      },
    })),
  };
}
