-- =====================================================================
--  FormaLive — Base de données PostgreSQL (version 1.0)
--  Conforme au cahier des charges v1.1 (sections 4, 5 et 7)
--  Compatible PostgreSQL 14+ (Neon / Vercel Marketplace)
--  Exécution : psql "$DATABASE_URL" -f schema.sql
-- =====================================================================

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgcrypto;   -- gen_random_uuid()

-- ---------------------------------------------------------------------
--  1. Types énumérés
-- ---------------------------------------------------------------------
CREATE TYPE role_utilisateur    AS ENUM ('admin', 'formateur');
CREATE TYPE statut_formation    AS ENUM ('brouillon', 'publiee', 'archivee');
CREATE TYPE type_support        AS ENUM ('pptx', 'pdf');
CREATE TYPE statut_conversion   AS ENUM ('en_attente', 'en_cours', 'termine', 'erreur');
CREATE TYPE type_diapo          AS ENUM ('importee', 'creee');          -- F2.1 / F2.3
CREATE TYPE type_activite       AS ENUM ('flash', 'vrai_faux', 'quiz', 'ouverte', 'auto_evaluation');
CREATE TYPE statut_session      AS ENUM ('planifiee', 'en_cours', 'terminee', 'annulee');
CREATE TYPE niveau_comprehension AS ENUM ('compris', 'a_revoir', 'perdu');
CREATE TYPE statut_moderation   AS ENUM ('a_valider', 'valide', 'masque');

-- ---------------------------------------------------------------------
--  2. Fonction commune : mise à jour automatique de maj_le
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION fn_maj_horodatage() RETURNS trigger AS $$
BEGIN
  NEW.maj_le := now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ---------------------------------------------------------------------
--  3. Comptes (administrateurs et formateurs) — section 3
-- ---------------------------------------------------------------------
CREATE TABLE utilisateurs (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nom                varchar(120) NOT NULL,
  email              varchar(255) NOT NULL,
  mot_de_passe_hash  varchar(255) NOT NULL,            -- haché (bcrypt/argon2), jamais en clair
  role               role_utilisateur NOT NULL DEFAULT 'formateur',
  actif              boolean NOT NULL DEFAULT true,
  derniere_connexion timestamptz,
  cree_le            timestamptz NOT NULL DEFAULT now(),
  maj_le             timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX ux_utilisateurs_email ON utilisateurs (lower(email));

-- ---------------------------------------------------------------------
--  4. Formations, modules, supports, diapos — F1 et F2
-- ---------------------------------------------------------------------
CREATE TABLE formations (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  formateur_id   uuid NOT NULL REFERENCES utilisateurs(id) ON DELETE RESTRICT,
  titre          varchar(200) NOT NULL,
  description    text,
  objectifs      text,
  public_vise    varchar(200),
  duree_minutes  integer CHECK (duree_minutes > 0),
  statut         statut_formation NOT NULL DEFAULT 'brouillon',
  source_id      uuid REFERENCES formations(id) ON DELETE SET NULL,   -- F1.3 : formation dupliquée depuis…
  cree_le        timestamptz NOT NULL DEFAULT now(),
  maj_le         timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ix_formations_formateur ON formations (formateur_id, statut);

CREATE TABLE modules (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  formation_id  uuid NOT NULL REFERENCES formations(id) ON DELETE CASCADE,
  titre         varchar(200) NOT NULL,
  ordre         integer NOT NULL CHECK (ordre > 0),
  UNIQUE (formation_id, ordre) DEFERRABLE INITIALLY DEFERRED
);

-- Fichier PowerPoint ou PDF importé (stocké dans Vercel Blob)
CREATE TABLE supports (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  formation_id       uuid NOT NULL REFERENCES formations(id) ON DELETE CASCADE,
  type               type_support NOT NULL,
  nom_fichier        varchar(255) NOT NULL,
  url_blob           text NOT NULL,
  taille_octets      bigint CHECK (taille_octets >= 0),
  statut_conversion  statut_conversion NOT NULL DEFAULT 'en_attente',
  message_erreur     text,
  nb_diapos          integer CHECK (nb_diapos >= 0),
  importe_par        uuid REFERENCES utilisateurs(id) ON DELETE SET NULL,
  cree_le            timestamptz NOT NULL DEFAULT now(),
  converti_le        timestamptz
);
CREATE INDEX ix_supports_formation ON supports (formation_id);

-- Une diapo = une page du PowerPoint importé (image) ou une diapo créée dans l'outil
CREATE TABLE diapos (
  id                     uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  formation_id           uuid NOT NULL REFERENCES formations(id) ON DELETE CASCADE,
  module_id              uuid REFERENCES modules(id) ON DELETE SET NULL,
  support_id             uuid REFERENCES supports(id) ON DELETE SET NULL,
  ordre                  integer NOT NULL CHECK (ordre > 0),
  type                   type_diapo NOT NULL DEFAULT 'importee',
  numero_page_source     integer CHECK (numero_page_source > 0),   -- page d'origine dans le .pptx/.pdf
  image_url              text,                                      -- rendu de la page (Vercel Blob)
  titre                  varchar(255),
  contenu                text,                                      -- diapos créées dans l'outil
  notes_presentateur     text,                                      -- F2.2 : notes lues dans le .pptx
  notes_formateur        text,                                      -- F2.4 : notes ajoutées dans FormaLive
  mesurer_comprehension  boolean NOT NULL DEFAULT true,
  mise_en_page           jsonb,                                     -- éditeur : éléments positionnés librement (sinon affichage automatique)
  cree_le                timestamptz NOT NULL DEFAULT now(),
  maj_le                 timestamptz NOT NULL DEFAULT now(),
  UNIQUE (formation_id, ordre) DEFERRABLE INITIALLY DEFERRED,
  CONSTRAINT ck_diapo_contenu CHECK (
    (type = 'importee' AND image_url IS NOT NULL) OR
    (type = 'creee'    AND (titre IS NOT NULL OR contenu IS NOT NULL OR image_url IS NOT NULL))
  )
);
CREATE INDEX ix_diapos_module ON diapos (module_id);

-- ---------------------------------------------------------------------
--  5. Activités (indépendantes du diaporama) — F2.5, F4.5, F1.6
-- ---------------------------------------------------------------------
CREATE TABLE activites (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  formateur_id        uuid NOT NULL REFERENCES utilisateurs(id) ON DELETE CASCADE,
  formation_id        uuid REFERENCES formations(id) ON DELETE CASCADE,  -- NULL = bibliothèque partagée
  type                type_activite NOT NULL,
  titre               varchar(255) NOT NULL,
  duree_secondes      integer CHECK (duree_secondes > 0),
  diapo_suggeree_id   uuid REFERENCES diapos(id) ON DELETE SET NULL,     -- simple suggestion de moment
  resultats_anonymes  boolean NOT NULL DEFAULT true,
  cree_le             timestamptz NOT NULL DEFAULT now(),
  maj_le              timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ix_activites_formation ON activites (formation_id);
CREATE INDEX ix_activites_formateur ON activites (formateur_id);

-- Une activité contient 1 question (flash, vrai/faux, ouverte, auto-éval) ou plusieurs (quiz)
CREATE TABLE activite_questions (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  activite_id  uuid NOT NULL REFERENCES activites(id) ON DELETE CASCADE,
  ordre        integer NOT NULL CHECK (ordre > 0),
  enonce       text NOT NULL,
  UNIQUE (activite_id, ordre) DEFERRABLE INITIALLY DEFERRED
);

CREATE TABLE activite_choix (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  question_id  uuid NOT NULL REFERENCES activite_questions(id) ON DELETE CASCADE,
  ordre        integer NOT NULL CHECK (ordre BETWEEN 1 AND 6),     -- lettres A à F
  libelle      varchar(255) NOT NULL,
  est_correct  boolean NOT NULL DEFAULT false,
  UNIQUE (question_id, ordre) DEFERRABLE INITIALLY DEFERRED
);

-- ---------------------------------------------------------------------
--  6. Sessions et participants — F1.4, F4.1, F8
-- ---------------------------------------------------------------------
CREATE TABLE sessions (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  formation_id       uuid NOT NULL REFERENCES formations(id) ON DELETE RESTRICT,
  formateur_id       uuid NOT NULL REFERENCES utilisateurs(id) ON DELETE RESTRICT,
  code_acces         varchar(6) NOT NULL CHECK (code_acces ~ '^[A-Z0-9]{6}$'),
  titre_groupe       varchar(200),
  lieu               varchar(200),
  date_prevue        timestamptz,
  demarree_le        timestamptz,
  terminee_le        timestamptz,
  statut             statut_session NOT NULL DEFAULT 'planifiee',
  diapo_courante_id  uuid REFERENCES diapos(id) ON DELETE SET NULL,
  seuil_alerte_perdu smallint NOT NULL DEFAULT 30 CHECK (seuil_alerte_perdu BETWEEN 1 AND 100),
  max_participants   integer NOT NULL DEFAULT 60 CHECK (max_participants > 0),
  cree_le            timestamptz NOT NULL DEFAULT now(),
  maj_le             timestamptz NOT NULL DEFAULT now(),
  CHECK (terminee_le IS NULL OR demarree_le IS NULL OR terminee_le >= demarree_le)
);
-- Un code ne peut être utilisé que par une seule session non terminée à la fois
CREATE UNIQUE INDEX ux_sessions_code_actif ON sessions (code_acces)
  WHERE statut IN ('planifiee', 'en_cours');
CREATE INDEX ix_sessions_formation ON sessions (formation_id, date_prevue);
-- Recherche par code à chaque actualisation des participants (toutes sessions, y compris terminées)
CREATE INDEX ix_sessions_code ON sessions (code_acces);

-- Participant sans compte : nom + jeton stocké dans son navigateur
CREATE TABLE participants (
  id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id           uuid NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  nom                  varchar(120) NOT NULL,
  prenom               varchar(120),
  telephone            varchar(30),                     -- feuille de présence (donnée personnelle, visible du formateur)
  structure            varchar(160),                    -- service / organisme
  jeton_hash           varchar(128) NOT NULL UNIQUE,     -- empreinte SHA-256 du jeton, jamais le jeton
  ajoute_manuellement  boolean NOT NULL DEFAULT false,   -- F8 : participant sans téléphone
  connecte_le          timestamptz NOT NULL DEFAULT now(),
  derniere_activite    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ix_participants_session ON participants (session_id);

-- ---------------------------------------------------------------------
--  7. Activités lancées et réponses — F4.5
-- ---------------------------------------------------------------------
CREATE TABLE lancements_activite (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id          uuid NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  activite_id         uuid NOT NULL REFERENCES activites(id) ON DELETE RESTRICT,
  diapo_id            uuid REFERENCES diapos(id) ON DELETE SET NULL,   -- diapo affichée au lancement
  lance_le            timestamptz NOT NULL DEFAULT now(),
  termine_le          timestamptz,
  resultats_affiches  boolean NOT NULL DEFAULT false,
  CHECK (termine_le IS NULL OR termine_le >= lance_le)
);
-- Une seule activité en cours à la fois par session
CREATE UNIQUE INDEX ux_lancement_en_cours ON lancements_activite (session_id) WHERE termine_le IS NULL;
-- Historique des activités d'une session (tableau de bord, lu toutes les quelques secondes)
CREATE INDEX ix_lancements_session ON lancements_activite (session_id, lance_le DESC);

CREATE TABLE reponses (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lancement_id    uuid NOT NULL REFERENCES lancements_activite(id) ON DELETE CASCADE,
  question_id     uuid NOT NULL REFERENCES activite_questions(id) ON DELETE CASCADE,
  participant_id  uuid NOT NULL REFERENCES participants(id) ON DELETE CASCADE,
  choix_id        uuid REFERENCES activite_choix(id) ON DELETE CASCADE,
  texte_libre     varchar(300),
  valeur_echelle  smallint CHECK (valeur_echelle BETWEEN 1 AND 5),     -- auto-évaluation
  est_correcte    boolean,                                             -- calculée par trigger
  repondu_le      timestamptz NOT NULL DEFAULT now(),
  UNIQUE (lancement_id, question_id, participant_id),
  CONSTRAINT ck_une_seule_forme CHECK (num_nonnulls(choix_id, texte_libre, valeur_echelle) = 1)
);
CREATE INDEX ix_reponses_question ON reponses (lancement_id, question_id);

-- Calcule est_correcte et vérifie que le choix appartient bien à la question
CREATE OR REPLACE FUNCTION fn_reponse_controle() RETURNS trigger AS $$
DECLARE v_correct boolean; v_question uuid;
BEGIN
  IF NEW.choix_id IS NOT NULL THEN
    SELECT est_correct, question_id INTO v_correct, v_question FROM activite_choix WHERE id = NEW.choix_id;
    IF v_question IS DISTINCT FROM NEW.question_id THEN
      RAISE EXCEPTION 'Le choix % n''appartient pas à la question %', NEW.choix_id, NEW.question_id;
    END IF;
    NEW.est_correcte := v_correct;
  ELSE
    NEW.est_correcte := NULL;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER tg_reponse_controle BEFORE INSERT OR UPDATE ON reponses
  FOR EACH ROW EXECUTE FUNCTION fn_reponse_controle();

-- ---------------------------------------------------------------------
--  8. Météo de compréhension, notes, questions de la salle — F4.4, F4.6
-- ---------------------------------------------------------------------
-- Dernier niveau indiqué par chaque participant sur chaque diapo (mis à jour par UPSERT)
CREATE TABLE meteo_comprehension (
  session_id      uuid NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  diapo_id        uuid NOT NULL REFERENCES diapos(id) ON DELETE CASCADE,
  participant_id  uuid NOT NULL REFERENCES participants(id) ON DELETE CASCADE,
  niveau          niveau_comprehension NOT NULL,
  maj_le          timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (session_id, diapo_id, participant_id)
);
CREATE INDEX ix_meteo_diapo ON meteo_comprehension (session_id, diapo_id, niveau);

CREATE TABLE notes_participant (
  participant_id  uuid NOT NULL REFERENCES participants(id) ON DELETE CASCADE,
  diapo_id        uuid NOT NULL REFERENCES diapos(id) ON DELETE CASCADE,
  texte           text NOT NULL,
  maj_le          timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (participant_id, diapo_id)
);

CREATE TABLE questions_salle (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id      uuid NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  participant_id  uuid REFERENCES participants(id) ON DELETE SET NULL,
  texte           varchar(500) NOT NULL,
  anonyme         boolean NOT NULL DEFAULT true,
  traitee         boolean NOT NULL DEFAULT false,
  traitee_le      timestamptz,
  posee_le        timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ix_questions_session ON questions_salle (session_id, traitee, posee_le);

CREATE TABLE votes_questions (
  question_id     uuid NOT NULL REFERENCES questions_salle(id) ON DELETE CASCADE,
  participant_id  uuid NOT NULL REFERENCES participants(id) ON DELETE CASCADE,
  vote_le         timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (question_id, participant_id)
);

-- ---------------------------------------------------------------------
--  9. Témoignages et modération — F7
-- ---------------------------------------------------------------------
CREATE TABLE temoignages (
  id                        uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id                uuid NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  participant_id            uuid NOT NULL UNIQUE REFERENCES participants(id) ON DELETE CASCADE,
  note_globale              smallint NOT NULL CHECK (note_globale BETWEEN 1 AND 5),
  note_contenu              smallint CHECK (note_contenu BETWEEN 1 AND 5),
  note_animation            smallint CHECK (note_animation BETWEEN 1 AND 5),
  note_organisation         smallint CHECK (note_organisation BETWEEN 1 AND 5),
  ce_que_je_retiens         varchar(1000),
  ce_que_je_vais_appliquer  varchar(1000),
  consentement_publication  boolean NOT NULL DEFAULT false,   -- F7.3 : case cochée par le participant
  afficher_nom              boolean NOT NULL DEFAULT false,
  statut_moderation         statut_moderation NOT NULL DEFAULT 'a_valider',
  mis_en_avant              boolean NOT NULL DEFAULT false,
  modere_par                uuid REFERENCES utilisateurs(id) ON DELETE SET NULL,
  modere_le                 timestamptz,
  envoye_le                 timestamptz NOT NULL DEFAULT now(),
  -- Règle du cahier : rien n'est publié sans consentement ET validation
  CONSTRAINT ck_publication_consentie CHECK (statut_moderation <> 'valide' OR consentement_publication),
  CONSTRAINT ck_nom_consenti          CHECK (NOT afficher_nom OR consentement_publication),
  CONSTRAINT ck_mise_en_avant         CHECK (NOT mis_en_avant OR statut_moderation = 'valide')
);
CREATE INDEX ix_temoignages_session ON temoignages (session_id, statut_moderation);

-- ---------------------------------------------------------------------
--  10. Triggers de mise à jour de maj_le
-- ---------------------------------------------------------------------
CREATE TRIGGER tg_maj_utilisateurs BEFORE UPDATE ON utilisateurs FOR EACH ROW EXECUTE FUNCTION fn_maj_horodatage();
CREATE TRIGGER tg_maj_formations   BEFORE UPDATE ON formations   FOR EACH ROW EXECUTE FUNCTION fn_maj_horodatage();
CREATE TRIGGER tg_maj_diapos       BEFORE UPDATE ON diapos       FOR EACH ROW EXECUTE FUNCTION fn_maj_horodatage();
CREATE TRIGGER tg_maj_activites    BEFORE UPDATE ON activites    FOR EACH ROW EXECUTE FUNCTION fn_maj_horodatage();
CREATE TRIGGER tg_maj_sessions     BEFORE UPDATE ON sessions     FOR EACH ROW EXECUTE FUNCTION fn_maj_horodatage();
CREATE TRIGGER tg_maj_meteo        BEFORE UPDATE ON meteo_comprehension FOR EACH ROW EXECUTE FUNCTION fn_maj_horodatage();
CREATE TRIGGER tg_maj_notes        BEFORE UPDATE ON notes_participant   FOR EACH ROW EXECUTE FUNCTION fn_maj_horodatage();

-- ---------------------------------------------------------------------
--  11. Vues pour le tableau de bord et le rapport de session — F9
-- ---------------------------------------------------------------------
-- Jauge de compréhension par diapo (alimente le donut et l'alerte)
CREATE VIEW v_meteo_diapo AS
SELECT m.session_id, m.diapo_id, d.ordre AS numero_diapo,
       count(*)                                         AS nb_reponses,
       count(*) FILTER (WHERE niveau = 'compris')       AS nb_compris,
       count(*) FILTER (WHERE niveau = 'a_revoir')      AS nb_a_revoir,
       count(*) FILTER (WHERE niveau = 'perdu')         AS nb_perdu,
       round(100.0 * count(*) FILTER (WHERE niveau = 'perdu') / count(*), 1) AS pct_perdu,
       (100.0 * count(*) FILTER (WHERE niveau = 'perdu') / count(*)) > s.seuil_alerte_perdu AS alerte
FROM meteo_comprehension m
JOIN diapos d   ON d.id = m.diapo_id
JOIN sessions s ON s.id = m.session_id
GROUP BY m.session_id, m.diapo_id, d.ordre, s.seuil_alerte_perdu;

-- Résultats par choix (barres A, B, C, D)
CREATE VIEW v_resultats_choix AS
SELECT l.session_id, l.id AS lancement_id, q.id AS question_id, q.ordre AS numero_question,
       c.id AS choix_id, chr(64 + c.ordre) AS lettre, c.libelle, c.est_correct,
       count(r.id) AS nb_reponses,
       round(100.0 * count(r.id) / NULLIF(sum(count(r.id)) OVER (PARTITION BY l.id, q.id), 0), 1) AS pourcentage
FROM lancements_activite l
JOIN activite_questions q ON q.activite_id = l.activite_id
JOIN activite_choix c     ON c.question_id = q.id
LEFT JOIN reponses r      ON r.lancement_id = l.id AND r.choix_id = c.id
GROUP BY l.session_id, l.id, q.id, q.ordre, c.id, c.ordre, c.libelle, c.est_correct;

-- Taux de réussite par question
CREATE VIEW v_reussite_question AS
SELECT l.session_id, l.id AS lancement_id, a.titre AS activite, a.type, q.ordre AS numero_question, q.enonce,
       count(r.id) AS nb_reponses,
       round(100.0 * count(r.id) FILTER (WHERE r.est_correcte) / NULLIF(count(r.id), 0), 1) AS pct_reussite
FROM lancements_activite l
JOIN activites a          ON a.id = l.activite_id
JOIN activite_questions q ON q.activite_id = a.id
LEFT JOIN reponses r      ON r.lancement_id = l.id AND r.question_id = q.id
GROUP BY l.session_id, l.id, a.titre, a.type, q.ordre, q.enonce;

-- Synthèse d'une session (présence, compréhension, satisfaction)
CREATE VIEW v_synthese_session AS
SELECT s.id AS session_id, f.titre AS formation, s.code_acces, s.statut, s.demarree_le, s.terminee_le,
       (SELECT count(*) FROM participants p WHERE p.session_id = s.id)                                  AS nb_participants,
       (SELECT count(*) FROM lancements_activite l WHERE l.session_id = s.id)                           AS nb_activites,
       (SELECT round(100.0 * count(*) FILTER (WHERE niveau = 'compris') / NULLIF(count(*), 0), 1)
          FROM meteo_comprehension m WHERE m.session_id = s.id)                                         AS pct_compris,
       (SELECT round(avg(note_globale), 2) FROM temoignages t WHERE t.session_id = s.id)                AS note_moyenne,
       (SELECT count(*) FROM temoignages t WHERE t.session_id = s.id)                                   AS nb_temoignages
FROM sessions s JOIN formations f ON f.id = s.formation_id;

-- Feuille de présence (F8)
CREATE VIEW v_presence AS
SELECT p.session_id, p.nom, p.prenom, p.telephone, p.structure, p.connecte_le, p.ajoute_manuellement
FROM participants p ORDER BY p.session_id, p.nom, p.prenom;

-- Témoignages publiables (page publique F7.5) : seulement consentis ET validés
CREATE VIEW v_temoignages_publics AS
SELECT t.id, f.titre AS formation, s.terminee_le::date AS date_session,
       CASE WHEN t.afficher_nom THEN trim(concat_ws(' ', p.prenom, p.nom)) ELSE 'Participant anonyme' END AS auteur,
       t.note_globale, t.ce_que_je_retiens, t.ce_que_je_vais_appliquer, t.mis_en_avant
FROM temoignages t
JOIN participants p ON p.id = t.participant_id
JOIN sessions s     ON s.id = t.session_id
JOIN formations f   ON f.id = s.formation_id
WHERE t.statut_moderation = 'valide' AND t.consentement_publication;

-- ---------------------------------------------------------------------
--  12. Droit de suppression (loi ivoirienne n° 2013-450)
-- ---------------------------------------------------------------------
-- Supprime toutes les données personnelles d'un participant (réponses, notes, météo,
-- votes et témoignage par cascade ; ses questions deviennent anonymes).
CREATE OR REPLACE FUNCTION fn_supprimer_participant(p_participant uuid) RETURNS void AS $$
BEGIN
  UPDATE questions_salle SET anonyme = true WHERE participant_id = p_participant;
  DELETE FROM participants WHERE id = p_participant;
END;
$$ LANGUAGE plpgsql;

COMMIT;
