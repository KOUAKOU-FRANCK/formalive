-- =====================================================================
--  FormaLive — Tests de la base (à lancer sur une base de TEST uniquement)
--  psql "$DATABASE_URL_TEST" -v ON_ERROR_STOP=1 -f tests.sql
--  Tout est annulé à la fin (ROLLBACK).
-- =====================================================================
BEGIN;
\set s '\'00000000-0000-4000-8000-0000000000e1\''

UPDATE sessions SET statut = 'en_cours', demarree_le = now() WHERE id = :s;

-- 10 participants
INSERT INTO participants (session_id, nom, structure, jeton_hash)
SELECT :s, 'Participant ' || g, 'Service ' || (g % 3 + 1), encode(digest('jeton-' || g, 'sha256'), 'hex')
FROM generate_series(1, 10) g;

-- Météo sur la diapo 3 : 6 compris, 1 à revoir, 3 perdus -> 30 % (pas d'alerte, seuil strict > 30)
INSERT INTO meteo_comprehension (session_id, diapo_id, participant_id, niveau)
SELECT :s, d.id, p.id, CASE WHEN rn <= 6 THEN 'compris' WHEN rn = 7 THEN 'a_revoir' ELSE 'perdu' END::niveau_comprehension
FROM (SELECT id, row_number() OVER (ORDER BY nom) rn FROM participants WHERE session_id = :s) p,
     diapos d WHERE d.formation_id = '00000000-0000-4000-8000-0000000000f1' AND d.ordre = 3;
-- Un participant change d'avis (UPSERT) -> 4 perdus = 40 % -> alerte
INSERT INTO meteo_comprehension (session_id, diapo_id, participant_id, niveau)
SELECT :s, d.id, p.id, 'perdu' FROM participants p, diapos d
WHERE p.session_id = :s AND p.nom = 'Participant 1' AND d.formation_id = '00000000-0000-4000-8000-0000000000f1' AND d.ordre = 3
ON CONFLICT (session_id, diapo_id, participant_id) DO UPDATE SET niveau = EXCLUDED.niveau;

\echo '--- Jauge de la diapo 3 (attendu : 10 réponses, 4 perdus, alerte = t)'
SELECT numero_diapo, nb_reponses, nb_compris, nb_a_revoir, nb_perdu, pct_perdu, alerte FROM v_meteo_diapo;

-- Lancement de la question flash + réponses (7 bonnes, 3 fausses)
INSERT INTO lancements_activite (id, session_id, activite_id)
VALUES ('00000000-0000-4000-8000-000000000101', :s, '00000000-0000-4000-8000-0000000000c1');
INSERT INTO reponses (lancement_id, question_id, participant_id, choix_id)
SELECT '00000000-0000-4000-8000-000000000101', '00000000-0000-4000-8000-0000000000d1', p.id,
       (SELECT id FROM activite_choix WHERE question_id = '00000000-0000-4000-8000-0000000000d1' AND ordre = CASE WHEN rn <= 7 THEN 2 ELSE 1 END)
FROM (SELECT id, row_number() OVER (ORDER BY nom) rn FROM participants WHERE session_id = :s) p;

\echo '--- Barres A/B/C/D (attendu : B = 70 %, A = 30 %)'
SELECT lettre, libelle, est_correct, nb_reponses, pourcentage FROM v_resultats_choix ORDER BY lettre;
\echo '--- Réussite (attendu : 70.0)'
SELECT activite, pct_reussite FROM v_reussite_question;

-- Contrôle : deuxième activité en cours interdite tant que la première n'est pas terminée
SAVEPOINT a;
\echo '--- Deux activités en cours (attendu : ERREUR ux_lancement_en_cours)'
\set ON_ERROR_STOP 0
INSERT INTO lancements_activite (session_id, activite_id) VALUES (:s, '00000000-0000-4000-8000-0000000000c2');
ROLLBACK TO SAVEPOINT a;

\echo '--- Choix d''une autre question (attendu : ERREUR « n''appartient pas »)'
INSERT INTO reponses (lancement_id, question_id, participant_id, choix_id)
SELECT '00000000-0000-4000-8000-000000000101', '00000000-0000-4000-8000-0000000000d1',
       (SELECT id FROM participants WHERE nom = 'Participant 1' AND session_id = :s),
       (SELECT id FROM activite_choix WHERE question_id = '00000000-0000-4000-8000-0000000000d2' AND ordre = 1);
ROLLBACK TO SAVEPOINT a;

\echo '--- Double réponse d''un même participant (attendu : ERREUR unique)'
INSERT INTO reponses (lancement_id, question_id, participant_id, choix_id)
SELECT '00000000-0000-4000-8000-000000000101', '00000000-0000-4000-8000-0000000000d1',
       (SELECT id FROM participants WHERE nom = 'Participant 1' AND session_id = :s),
       (SELECT id FROM activite_choix WHERE question_id = '00000000-0000-4000-8000-0000000000d1' AND ordre = 3);
ROLLBACK TO SAVEPOINT a;

-- Témoignages
INSERT INTO temoignages (session_id, participant_id, note_globale, ce_que_je_retiens, consentement_publication, afficher_nom)
SELECT :s, id, 5, 'La probité', true, true FROM participants WHERE nom = 'Participant 2' AND session_id = :s;
INSERT INTO temoignages (session_id, participant_id, note_globale, ce_que_je_retiens, consentement_publication)
SELECT :s, id, 4, 'La neutralité', false FROM participants WHERE nom = 'Participant 3' AND session_id = :s;
SAVEPOINT b;
\echo '--- Valider un témoignage sans consentement (attendu : ERREUR ck_publication_consentie)'
UPDATE temoignages SET statut_moderation = 'valide'
WHERE participant_id = (SELECT id FROM participants WHERE nom = 'Participant 3' AND session_id = :s);
ROLLBACK TO SAVEPOINT b;
\set ON_ERROR_STOP 1
UPDATE temoignages SET statut_moderation = 'valide', modere_par = '00000000-0000-4000-8000-000000000002', modere_le = now()
WHERE participant_id = (SELECT id FROM participants WHERE nom = 'Participant 2' AND session_id = :s);

\echo '--- Témoignages publics (attendu : 1 ligne, Participant 2)'
SELECT auteur, note_globale, ce_que_je_retiens FROM v_temoignages_publics;

\echo '--- Synthèse de session'
UPDATE lancements_activite SET termine_le = now(), resultats_affiches = true WHERE id = '00000000-0000-4000-8000-000000000101';
SELECT formation, code_acces, nb_participants, nb_activites, pct_compris, note_moyenne, nb_temoignages FROM v_synthese_session;

\echo '--- Droit de suppression (attendu : 9 participants, 9 réponses)'
SELECT fn_supprimer_participant(id) FROM participants WHERE nom = 'Participant 10' AND session_id = :s;
SELECT (SELECT count(*) FROM participants) AS participants, (SELECT count(*) FROM reponses) AS reponses;

ROLLBACK;
