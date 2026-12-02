/** Couleurs des lettres de réponse (A, B, C…), identiques côté formateur et participant */
const LETTER_BG = ["bg-blue-500", "bg-violet-500", "bg-emerald-500", "bg-amber-500", "bg-pink-500", "bg-teal-500"];
const LETTER_SOFT = ["bg-blue-50", "bg-violet-50", "bg-emerald-50", "bg-amber-50", "bg-pink-50", "bg-teal-50"];
const LETTER_MUTED = ["bg-blue-300", "bg-violet-300", "bg-emerald-300", "bg-amber-300", "bg-pink-300", "bg-teal-300"];
const LETTER_RING = ["ring-blue-500", "ring-violet-500", "ring-emerald-500", "ring-amber-500", "ring-pink-500", "ring-teal-500"];

export const letterColor = (i: number) => LETTER_BG[i % LETTER_BG.length];
export const letterSoft = (i: number) => LETTER_SOFT[i % LETTER_SOFT.length];
export const letterMuted = (i: number) => LETTER_MUTED[i % LETTER_MUTED.length];
export const letterRing = (i: number) => LETTER_RING[i % LETTER_RING.length];

export const TYPE_LABEL: Record<string, string> = {
  flash: "Question flash",
  vrai_faux: "Vrai ou faux",
  quiz: "Quiz",
  ouverte: "Question ouverte",
  auto_evaluation: "Auto-évaluation",
};
