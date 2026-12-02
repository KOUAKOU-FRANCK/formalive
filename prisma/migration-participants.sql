-- =====================================================================
--  FormaLive — feuille de présence : prénom et téléphone des participants
--
--  Colonnes facultatives (les participants existants ne sont pas modifiés).
--  Le téléphone est une donnée personnelle : visible du formateur seulement,
--  effacé avec le participant par fn_supprimer_participant (droit de suppression).
-- =====================================================================
BEGIN;

ALTER TABLE participants ADD COLUMN IF NOT EXISTS prenom    varchar(120);
ALTER TABLE participants ADD COLUMN IF NOT EXISTS telephone varchar(30);

-- Vues recréées pour inclure le prénom (et le téléphone pour la feuille de présence)
DROP VIEW IF EXISTS v_presence;
CREATE VIEW v_presence AS
SELECT p.session_id, p.nom, p.prenom, p.telephone, p.structure, p.connecte_le, p.ajoute_manuellement
FROM participants p ORDER BY p.session_id, p.nom, p.prenom;

DROP VIEW IF EXISTS v_temoignages_publics;
CREATE VIEW v_temoignages_publics AS
SELECT t.id, f.titre AS formation, s.terminee_le::date AS date_session,
       CASE WHEN t.afficher_nom THEN trim(concat_ws(' ', p.prenom, p.nom)) ELSE 'Participant anonyme' END AS auteur,
       t.note_globale, t.ce_que_je_retiens, t.ce_que_je_vais_appliquer, t.mis_en_avant
FROM temoignages t
JOIN participants p ON p.id = t.participant_id
JOIN sessions s     ON s.id = t.session_id
JOIN formations f   ON f.id = s.formation_id
WHERE t.statut_moderation = 'valide' AND t.consentement_publication;

-- Sécurité Supabase : les vues recréées s'exécutent avec les droits de l'appelant
-- et restent fermées à l'API publique (même règles que prisma/supabase-securite.sql)
ALTER VIEW v_presence SET (security_invoker = true);
ALTER VIEW v_temoignages_publics SET (security_invoker = true);
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON v_presence, v_temoignages_publics FROM anon, authenticated;
  END IF;
END $$;

COMMIT;
