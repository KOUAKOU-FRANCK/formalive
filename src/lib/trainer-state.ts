import { prisma } from "./db";
import type { CurrentUser } from "./auth";
import { ownerFilter } from "./auth";
import { ACTIVITY_INCLUDE, ONLINE_WINDOW_MS, closeIfExpired, currentIndex, lancementResults, meteoStats, scoreOf } from "./domain";
import { notify } from "./realtime";
import { fullName } from "./people";

/**
 * Session « courante » : en cours, sinon celle terminée il y a moins de 12 h
 * (pour consulter les avis juste après), sinon la prochaine planifiée, sinon la dernière terminée.
 */
export async function findCurrentSessionId(user: CurrentUser) {
  const where = ownerFilter(user);
  const now = Date.now();
  // Une seule requête pour les candidates, choix fait ensuite en mémoire
  const rows = await prisma.sessions.findMany({
    where: {
      ...where,
      OR: [
        { statut: { in: ["en_cours", "planifiee"] } },
        { statut: "terminee", terminee_le: { gt: new Date(now - 30 * 24 * 3600_000) } },
      ],
    },
    select: { id: true, statut: true, demarree_le: true, terminee_le: true, date_prevue: true, cree_le: true },
    take: 200,
  });
  const t = (d: Date | null) => d?.getTime() ?? 0;
  const enCours = rows.filter((r) => r.statut === "en_cours").sort((x, y) => t(y.demarree_le) - t(x.demarree_le));
  const terminees = rows.filter((r) => r.statut === "terminee").sort((x, y) => t(y.terminee_le) - t(x.terminee_le));
  const recente = terminees.find((r) => t(r.terminee_le) > now - 12 * 3600_000);
  const planifiees = rows
    .filter((r) => r.statut === "planifiee")
    .sort(
      (x, y) =>
        (x.date_prevue ? t(x.date_prevue) : Infinity) - (y.date_prevue ? t(y.date_prevue) : Infinity) ||
        t(y.cree_le) - t(x.cree_le),
    );
  const pick = enCours[0] ?? recente ?? planifiees[0] ?? terminees[0];
  if (pick) return pick.id;
  // Repli rare : dernière session terminée il y a plus de 30 jours
  const last = await prisma.sessions.findFirst({
    where: { ...where, statut: "terminee" },
    orderBy: { terminee_le: "desc" },
    select: { id: true },
  });
  return last?.id ?? null;
}

/** État complet d'une session pour le tableau de bord du formateur */
export async function trainerSessionState(sessionId: string) {
  // Une seule requête SQL (jointures, preview « relationJoins ») au lieu d'une par relation
  const session = await prisma.sessions.findUnique({
    where: { id: sessionId },
    include: {
      formations: {
        select: {
          id: true,
          titre: true,
          duree_minutes: true,
          diapos: { orderBy: { ordre: "asc" } },
          activites: {
            orderBy: { cree_le: "asc" },
            include: { ...ACTIVITY_INCLUDE, _count: { select: { lancements_activite: true } } },
          },
        },
      },
      utilisateurs: { select: { nom: true } },
      participants: { orderBy: { connecte_le: "asc" } },
      meteo_comprehension: { select: { participant_id: true, diapo_id: true, niveau: true } },
      questions_salle: {
        orderBy: { posee_le: "asc" },
        include: {
          participants: { select: { nom: true, prenom: true } },
          _count: { select: { votes_questions: true } },
        },
      },
      lancements_activite: {
        orderBy: { lance_le: "desc" },
        include: {
          activites: { include: ACTIVITY_INCLUDE },
          reponses: {
            select: {
              question_id: true, participant_id: true, choix_id: true,
              texte_libre: true, valeur_echelle: true, est_correcte: true,
            },
          },
        },
      },
      temoignages: {
        orderBy: { envoye_le: "desc" },
        include: { participants: { select: { nom: true, prenom: true } } },
      },
    },
  });
  if (!session) return null;

  const { diapos, activites } = session.formations;
  const meteo = session.meteo_comprehension;

  const idx = currentIndex(diapos, session.diapo_courante_id);
  const current = diapos[idx];
  const meteoCurrent = meteo.filter((m) => m.diapo_id === current?.id);
  const now = Date.now();

  // Activité chronométrée arrivée à son terme : fermée automatiquement
  for (const l of session.lancements_activite) {
    const closed = await closeIfExpired({ id: l.id, lance_le: l.lance_le, termine_le: l.termine_le, duree_secondes: l.activites.duree_secondes });
    if (closed) {
      l.termine_le = closed;
      notify(session.code_acces, "tous");
    }
  }

  const lancements = session.lancements_activite.map((l) => ({
    id: l.id,
    en_cours: l.termine_le === null,
    lance_le: l.lance_le,
    termine_le: l.termine_le,
    resultats_affiches: l.resultats_affiches,
    activite: {
      id: l.activites.id,
      type: l.activites.type,
      titre: l.activites.titre,
      duree_secondes: l.activites.duree_secondes,
      resultats_anonymes: l.activites.resultats_anonymes,
    },
    resultats: lancementResults(l.activites.type, l.activites.activite_questions, l.reponses, true),
    // Résultat de chaque participant, seulement si l'activité n'est pas anonyme
    scores: l.activites.resultats_anonymes
      ? null
      : session.participants
          .map((p) => ({ participant_id: p.id, nom: fullName(p), ...scoreOf(l.activites.activite_questions, l.reponses, p.id) }))
          .sort((a, b) => b.bonnes - a.bonnes || b.repondues - a.repondues || a.nom.localeCompare(b.nom)),
  }));

  const notes = session.temoignages.map((t) => t.note_globale);

  return {
    session: {
      id: session.id,
      code: session.code_acces,
      statut: session.statut,
      titre_groupe: session.titre_groupe,
      lieu: session.lieu,
      date_prevue: session.date_prevue,
      demarree_le: session.demarree_le,
      terminee_le: session.terminee_le,
      seuil_alerte_perdu: session.seuil_alerte_perdu,
      max_participants: session.max_participants,
      formateur: session.utilisateurs.nom,
      index: idx,
    },
    formation: {
      id: session.formations.id,
      titre: session.formations.titre,
      duree_minutes: session.formations.duree_minutes,
    },
    diapos: diapos.map((d) => ({
      id: d.id,
      ordre: d.ordre,
      type: d.type,
      titre: d.titre,
      contenu: d.contenu,
      image_url: d.image_url,
      notes_formateur: d.notes_formateur,
      notes_presentateur: d.notes_presentateur,
      mesurer_comprehension: d.mesurer_comprehension,
      mise_en_page: d.mise_en_page,
    })),
    participants: {
      presents: session.participants.filter((p) => now - p.derniere_activite.getTime() < ONLINE_WINDOW_MS).length,
      total: session.participants.length,
      liste: session.participants.map((p) => ({
        id: p.id,
        nom: fullName(p),
        nom_famille: p.nom,
        prenom: p.prenom,
        telephone: p.telephone,
        structure: p.structure,
        ajoute_manuellement: p.ajoute_manuellement,
        connecte_le: p.connecte_le,
        present: now - p.derniere_activite.getTime() < ONLINE_WINDOW_MS,
        niveau: meteoCurrent.find((m) => m.participant_id === p.id)?.niveau ?? null,
      })),
    },
    meteo: meteoStats(meteoCurrent, session.seuil_alerte_perdu),
    meteoParDiapo: diapos.map((d) => ({
      diapo_id: d.id,
      ordre: d.ordre,
      ...meteoStats(meteo.filter((m) => m.diapo_id === d.id), session.seuil_alerte_perdu),
    })),
    questions: session.questions_salle
      .map((q) => ({
        id: q.id,
        texte: q.texte,
        auteur: q.anonyme ? null : q.participants ? fullName(q.participants) : null,
        traitee: q.traitee,
        posee_le: q.posee_le,
        votes: q._count.votes_questions,
      }))
      .sort((a, b) => Number(a.traitee) - Number(b.traitee) || b.votes - a.votes || +a.posee_le - +b.posee_le),
    activites: activites.map((a) => ({
      id: a.id,
      type: a.type,
      titre: a.titre,
      duree_secondes: a.duree_secondes,
      resultats_anonymes: a.resultats_anonymes,
      diapo_suggeree_id: a.diapo_suggeree_id,
      nb_lancements: a._count.lancements_activite,
      questions: a.activite_questions.map((q) => ({
        id: q.id,
        enonce: q.enonce,
        choix: q.activite_choix.map((c) => ({ id: c.id, libelle: c.libelle, est_correct: c.est_correct })),
      })),
    })),
    lancements,
    lancementEnCours: lancements.find((l) => l.en_cours) ?? null,
    temoignages: {
      moyenne: notes.length ? notes.reduce((a, b) => a + b, 0) / notes.length : null,
      liste: session.temoignages.map((t) => ({
        id: t.id,
        auteur: fullName(t.participants),
        note_globale: t.note_globale,
        note_contenu: t.note_contenu,
        note_animation: t.note_animation,
        note_organisation: t.note_organisation,
        ce_que_je_retiens: t.ce_que_je_retiens,
        ce_que_je_vais_appliquer: t.ce_que_je_vais_appliquer,
        consentement_publication: t.consentement_publication,
        afficher_nom: t.afficher_nom,
        statut_moderation: t.statut_moderation,
        mis_en_avant: t.mis_en_avant,
        envoye_le: t.envoye_le,
      })),
    },
  };
}

export type TrainerState = NonNullable<Awaited<ReturnType<typeof trainerSessionState>>>;
