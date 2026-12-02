import type { NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { error, json } from "@/lib/http";
import { notify } from "@/lib/realtime";
import { fullName } from "@/lib/people";
import {
  ACTIVITY_INCLUDE,
  closeIfExpired,
  ONLINE_WINDOW_MS,
  PARTICIPANT_HEADER,
  currentIndex,
  findSessionByCode,
  hashToken,
  lancementResults,
} from "@/lib/domain";

const publicDiapo = (d: {
  id: string; ordre: number; type: string; titre: string | null; contenu: string | null;
  image_url: string | null; mesurer_comprehension: boolean; mise_en_page: unknown;
}) => ({
  id: d.id,
  ordre: d.ordre,
  type: d.type,
  titre: d.titre,
  contenu: d.contenu,
  image_url: d.image_url,
  mesurer_comprehension: d.mesurer_comprehension,
  mise_en_page: d.mise_en_page,
});

/**
 * État de la session côté participant (en-tête x-participant-token),
 * ou état public sans jeton (vérification du code, écran de projection).
 *
 * Appelée toutes les 1,5 s par chaque participant : les requêtes sont regroupées
 * en deux vagues parallèles (≈ 2 allers-retours vers la base au lieu de 6+).
 */
export async function GET(req: NextRequest, ctx: RouteContext<"/api/live/[code]">) {
  const { code } = await ctx.params;
  const token = req.headers.get(PARTICIPANT_HEADER);

  // Vague 1 : la session et le participant ne dépendent pas l'un de l'autre
  const [session, participantRow] = await Promise.all([
    findSessionByCode(code),
    token ? prisma.participants.findUnique({ where: { jeton_hash: hashToken(token) } }) : null,
  ]);
  if (!session) return error("Aucune session ne correspond à ce code", 404);
  const participant = participantRow && participantRow.session_id === session.id ? participantRow : null;

  const now = Date.now();
  const pid = participant?.id;

  // Vague 2 : tout le reste en parallèle
  const [formation, presents, lancementRow, meteo, notes, questions, temoignage, historique] = await Promise.all([
    prisma.formations.findUnique({
      where: { id: session.formation_id },
      select: {
        titre: true,
        utilisateurs: { select: { nom: true } },
        diapos: { orderBy: { ordre: "asc" } },
      },
    }),
    prisma.participants.count({
      where: { session_id: session.id, derniere_activite: { gt: new Date(now - ONLINE_WINDOW_MS) } },
    }),
    prisma.lancements_activite.findFirst({
      where: { session_id: session.id, termine_le: null },
      include: {
        activites: { include: ACTIVITY_INCLUDE },
        reponses: {
          select: {
            question_id: true, participant_id: true, choix_id: true,
            texte_libre: true, valeur_echelle: true, est_correcte: true,
          },
        },
      },
    }),
    pid
      ? prisma.meteo_comprehension.findMany({
          // session_id en premier : utilise la clé primaire (session_id, diapo_id, participant_id)
          where: { session_id: session.id, participant_id: pid },
          select: { diapo_id: true, niveau: true },
        })
      : null,
    pid
      ? prisma.notes_participant.findMany({ where: { participant_id: pid }, select: { diapo_id: true, texte: true } })
      : null,
    pid
      ? prisma.questions_salle.findMany({
          where: { session_id: session.id },
          orderBy: { posee_le: "asc" },
          include: {
            participants: { select: { nom: true, prenom: true } },
            votes_questions: { select: { participant_id: true } },
          },
        })
      : null,
    pid ? prisma.temoignages.findUnique({ where: { participant_id: pid }, select: { id: true } }) : null,
    // Activités terminées ou dont les résultats sont visibles (signature des résultats à recharger)
    pid
      ? prisma.lancements_activite.findMany({
          where: { session_id: session.id, OR: [{ termine_le: { not: null } }, { resultats_affiches: true }] },
          select: { id: true, termine_le: true, resultats_affiches: true },
          orderBy: { lance_le: "desc" },
          take: 30,
        })
      : null,
    // Présence : mise à jour au plus toutes les 10 s, sans attendre de résultat
    participant && now - participant.derniere_activite.getTime() > 10_000
      ? prisma.participants.update({ where: { id: participant.id }, data: { derniere_activite: new Date() } })
      : null,
  ]);

  // Temps écoulé : l'activité est terminée automatiquement, chacun reçoit alors sa correction
  let lancement = lancementRow;
  if (lancement && (await closeIfExpired({ ...lancement, duree_secondes: lancement.activites.duree_secondes }))) {
    notify(session.code_acces, "tous");
    lancement = null;
  }

  const diapos = formation?.diapos ?? [];
  const idx = currentIndex(diapos, session.diapo_courante_id);
  const base = {
    code: session.code_acces,
    statut: session.statut,
    titre: formation?.titre ?? "",
    titre_groupe: session.titre_groupe,
    formateur: formation?.utilisateurs.nom ?? "",
    index: idx,
    nbDiapos: diapos.length,
    presents,
  };

  const activity = (participantId: string | null) => {
    if (!lancement) return null;
    const a = lancement.activites;
    const order = new Map(a.activite_questions.map((q) => [q.id, q.ordre]));
    const mine = participantId
      ? lancement.reponses
          .filter((r) => r.participant_id === participantId)
          .sort((x, y) => (order.get(x.question_id) ?? 0) - (order.get(y.question_id) ?? 0))
      : [];
    return {
      lancement_id: lancement.id,
      type: a.type,
      titre: a.titre,
      lance_le: lancement.lance_le,
      duree_secondes: a.duree_secondes,
      questions: a.activite_questions.map((q) => ({
        id: q.id,
        enonce: q.enonce,
        choix: q.activite_choix.map((c) => ({
          id: c.id,
          lettre: String.fromCharCode(64 + c.ordre),
          libelle: c.libelle,
        })),
      })),
      mesReponses: mine.map((r) => ({
        question_id: r.question_id,
        choix_id: r.choix_id,
        texte_libre: r.texte_libre,
        valeur_echelle: r.valeur_echelle,
        est_correcte: lancement.resultats_affiches ? r.est_correcte : null,
      })),
      resultats: lancement.resultats_affiches
        ? lancementResults(a.type, a.activite_questions, lancement.reponses, true)
        : null,
    };
  };

  if (!participant) {
    return json({ ...base, diapo: diapos[idx] ? publicDiapo(diapos[idx]) : null, activite: activity(null) });
  }

  return json({
    ...base,
    // Le participant peut revoir les diapos passées, pas celles à venir
    diapos: diapos.slice(0, idx + 1).map(publicDiapo),
    moi: {
      nom: fullName(participant),
      niveaux: Object.fromEntries((meteo ?? []).map((m) => [m.diapo_id, m.niveau])),
      notes: Object.fromEntries((notes ?? []).map((n) => [n.diapo_id, n.texte])),
      temoignageEnvoye: Boolean(temoignage),
    },
    questions: (questions ?? [])
      .map((q) => ({
        id: q.id,
        texte: q.texte,
        auteur: q.anonyme ? null : q.participants ? fullName(q.participants) : null,
        miennes: q.participant_id === participant.id,
        traitee: q.traitee,
        votes: q.votes_questions.length,
        aVote: q.votes_questions.some((v) => v.participant_id === participant.id),
        posee_le: q.posee_le,
      }))
      .sort((a, b) => Number(a.traitee) - Number(b.traitee) || b.votes - a.votes),
    activite: activity(participant.id),
    // Change dès qu'une activité se termine ou que ses résultats sont affichés : l'écran recharge alors « Mes résultats »
    resultatsVersion: (historique ?? []).map((h) => `${h.id}:${h.termine_le ? 1 : 0}${h.resultats_affiches ? 1 : 0}`).join(",") || null,
  });
}
