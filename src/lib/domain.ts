import { createHash, randomBytes, randomInt } from "crypto";
import type { NextRequest } from "next/server";
import { prisma } from "./db";

// ---------------------------------------------------------------------------
//  Codes de session : 6 caractères [A-Z0-9] (contrainte de la base),
//  sans caractères ambigus (0/O, 1/I/L) pour la lecture à l'écran.
// ---------------------------------------------------------------------------
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

export async function generateSessionCode(): Promise<string> {
  for (let attempt = 0; attempt < 30; attempt++) {
    let code = "";
    for (let i = 0; i < 6; i++) code += ALPHABET[randomInt(ALPHABET.length)];
    const used = await prisma.sessions.findFirst({
      where: { code_acces: code, statut: { in: ["planifiee", "en_cours"] } },
      select: { id: true },
    });
    if (!used) return code;
  }
  throw new Error("Impossible de générer un code de session");
}

export function normalizeCode(code: string) {
  return code.replace(/\s+/g, "").toUpperCase().slice(0, 6);
}

/**
 * Session correspondant à un code : la session active (planifiée / en cours) en priorité,
 * sinon la plus récemment terminée (pour permettre l'envoi des témoignages).
 */
export async function findSessionByCode(code: string) {
  const c = normalizeCode(code);
  // Une seule requête (un code n'a qu'une session active, et peu de sessions terminées)
  const sessions = await prisma.sessions.findMany({
    where: { code_acces: c, statut: { in: ["planifiee", "en_cours", "terminee"] } },
    orderBy: { terminee_le: { sort: "desc", nulls: "first" } },
    take: 5,
  });
  return sessions.find((s) => s.statut !== "terminee") ?? sessions[0] ?? null;
}

// ---------------------------------------------------------------------------
//  Participants : jeton aléatoire côté navigateur, seule son empreinte est stockée
// ---------------------------------------------------------------------------
export const PARTICIPANT_HEADER = "x-participant-token";

export function newParticipantToken() {
  const token = randomBytes(24).toString("base64url");
  return { token, hash: hashToken(token) };
}

export function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export async function getParticipant(req: NextRequest, code: string) {
  const token = req.headers.get(PARTICIPANT_HEADER);
  if (!token) return null;
  const p = await prisma.participants.findUnique({
    where: { jeton_hash: hashToken(token) },
    include: { sessions: true },
  });
  if (!p || p.sessions.code_acces !== normalizeCode(code)) return null;
  return p;
}

/** Participants considérés présents : actifs dans les 30 dernières secondes */
export const ONLINE_WINDOW_MS = 30_000;

// ---------------------------------------------------------------------------
//  Diapos
// ---------------------------------------------------------------------------
export async function orderedDiapos(formationId: string) {
  return prisma.diapos.findMany({ where: { formation_id: formationId }, orderBy: { ordre: "asc" } });
}

/** Index (0-based) de la diapo courante d'une session */
export function currentIndex(diapos: { id: string }[], currentId: string | null) {
  const i = currentId ? diapos.findIndex((d) => d.id === currentId) : -1;
  return i < 0 ? 0 : i;
}

// ---------------------------------------------------------------------------
//  Statistiques
// ---------------------------------------------------------------------------
export function meteoStats(levels: { niveau: string }[], seuil: number) {
  const total = levels.length;
  const n = (l: string) => levels.filter((x) => x.niveau === l).length;
  const pct = (k: number) => (total ? Math.round((k / total) * 100) : 0);
  const perdu = n("perdu");
  return {
    total,
    compris: pct(n("compris")),
    aRevoir: pct(n("a_revoir")),
    perdu: pct(perdu),
    // même règle que la vue v_meteo_diapo : strictement au-dessus du seuil
    alerte: total > 0 && (100 * perdu) / total > seuil,
    seuil,
  };
}

type QuestionWithChoix = {
  id: string;
  ordre: number;
  enonce: string;
  activite_choix: { id: string; ordre: number; libelle: string; est_correct: boolean }[];
};
type Reponse = {
  question_id: string;
  participant_id: string;
  choix_id: string | null;
  texte_libre: string | null;
  valeur_echelle: number | null;
  est_correcte: boolean | null;
};

/** Résultats d'un lancement, question par question */
export function lancementResults(
  type: string,
  questions: QuestionWithChoix[],
  reponses: Reponse[],
  revealCorrect: boolean,
) {
  const participants = new Set(reponses.map((r) => r.participant_id)).size;
  return {
    participants,
    questions: questions.map((q) => {
      const rs = reponses.filter((r) => r.question_id === q.id);
      const total = rs.length;
      const pct = (k: number) => (total ? Math.round((k / total) * 100) : 0);
      const choix = q.activite_choix.map((c) => {
        const count = rs.filter((r) => r.choix_id === c.id).length;
        return {
          id: c.id,
          lettre: String.fromCharCode(64 + c.ordre),
          libelle: c.libelle,
          count,
          pct: pct(count),
          est_correct: revealCorrect ? c.est_correct : undefined,
        };
      });
      const echelle =
        type === "auto_evaluation"
          ? [1, 2, 3, 4, 5].map((v) => {
              const count = rs.filter((r) => r.valeur_echelle === v).length;
              return { valeur: v, count, pct: pct(count) };
            })
          : [];
      const moyenne =
        type === "auto_evaluation" && total
          ? rs.reduce((a, r) => a + (r.valeur_echelle ?? 0), 0) / total
          : null;
      const corrects = rs.filter((r) => r.est_correcte).length;
      return {
        id: q.id,
        ordre: q.ordre,
        enonce: q.enonce,
        total,
        choix,
        echelle,
        moyenne,
        textes: rs.map((r) => r.texte_libre).filter((t): t is string => Boolean(t)),
        reussite: revealCorrect && q.activite_choix.some((c) => c.est_correct) ? pct(corrects) : null,
      };
    }),
  };
}

export const ACTIVITY_INCLUDE = {
  activite_questions: {
    orderBy: { ordre: "asc" as const },
    include: { activite_choix: { orderBy: { ordre: "asc" as const } } },
  },
};

// ---------------------------------------------------------------------------
//  Activités : fin automatique et résultats individuels
// ---------------------------------------------------------------------------
/** Marge accordée après la fin du temps (réseau lent) */
export const ANSWER_GRACE_MS = 3000;

/**
 * Une activité chronométrée dont le temps est écoulé est terminée automatiquement
 * (la fin est datée à l'heure prévue). Renvoie la date de fin si elle vient d'être posée.
 */
export async function closeIfExpired(l: { id: string; lance_le: Date; termine_le: Date | null; duree_secondes: number | null }) {
  if (l.termine_le || !l.duree_secondes) return null;
  const end = new Date(l.lance_le.getTime() + l.duree_secondes * 1000);
  if (Date.now() < end.getTime() + ANSWER_GRACE_MS) return null;
  await prisma.lancements_activite.updateMany({ where: { id: l.id, termine_le: null }, data: { termine_le: end } });
  return end;
}

type QChoix = { id: string; ordre: number; enonce: string; activite_choix: { id: string; ordre: number; libelle: string; est_correct: boolean }[] };
type Rep = { question_id: string; participant_id: string; choix_id: string | null; texte_libre: string | null; valeur_echelle: number | null; est_correcte: boolean | null };

/** Score d'un participant : bonnes réponses parmi les questions qui ont une bonne réponse */
export function scoreOf(questions: QChoix[], reponses: Rep[], participantId: string) {
  const graded = questions.filter((q) => q.activite_choix.some((c) => c.est_correct));
  const mine = reponses.filter((r) => r.participant_id === participantId);
  return {
    repondues: mine.length,
    total: questions.length,
    notees: graded.length,
    bonnes: mine.filter((r) => r.est_correcte && graded.some((q) => q.id === r.question_id)).length,
  };
}

/** Correction détaillée pour un participant : sa réponse, la bonne réponse et la répartition du groupe */
export function personalResult(type: string, questions: QChoix[], reponses: Rep[], participantId: string) {
  const group = lancementResults(type, questions, reponses, true);
  const mine = new Map(reponses.filter((r) => r.participant_id === participantId).map((r) => [r.question_id, r]));
  return {
    score: scoreOf(questions, reponses, participantId),
    participants: group.participants,
    questions: questions.map((q) => {
      const r = mine.get(q.id);
      const g = group.questions.find((x) => x.id === q.id)!;
      const graded = q.activite_choix.some((c) => c.est_correct);
      return {
        id: q.id,
        enonce: q.enonce,
        repondu: Boolean(r),
        correcte: graded && r ? Boolean(r.est_correcte) : null,
        choix: g.choix.map((c) => ({ ...c, mien: r?.choix_id === c.id })),
        monTexte: r?.texte_libre ?? null,
        maValeur: r?.valeur_echelle ?? null,
        moyenne: g.moyenne,
        echelle: g.echelle,
        textes: g.textes,
        total: g.total,
      };
    }),
  };
}
