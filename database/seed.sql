-- =====================================================================
--  FormaLive — Données de démonstration
--  Formation « Éthique et déontologie dans le service public »
--  (18 diapos du PowerPoint d'origine + 4 activités + 1 session)
--  Exécution : psql "$DATABASE_URL" -f seed.sql   (après schema.sql)
-- =====================================================================

BEGIN;

-- Comptes : le hachage doit être généré par l'application (bcrypt / argon2).
-- Remplacez la valeur ci-dessous avant toute mise en ligne.
INSERT INTO utilisateurs (id, nom, email, mot_de_passe_hash, role) VALUES
 ('00000000-0000-4000-8000-000000000001', 'Administrateur FormaLive', 'admin@formalive.app',     'A_REMPLACER_PAR_UN_HACHAGE', 'admin'),
 ('00000000-0000-4000-8000-000000000002', 'M. Boniface Nagnin TUO',   'formateur@formalive.app', 'A_REMPLACER_PAR_UN_HACHAGE', 'formateur');

INSERT INTO formations (id, formateur_id, titre, description, public_vise, statut) VALUES
 ('00000000-0000-4000-8000-0000000000f1', '00000000-0000-4000-8000-000000000002',
  'Éthique et déontologie dans le service public',
  'Formation des personnels de la Mairie de Port-Bouët.',
  'Personnels de la Mairie de Port-Bouët', 'publiee');

-- Modules = parties du plan de la présentation (diapo 2)
INSERT INTO modules (id, formation_id, titre, ordre) VALUES
 ('00000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-0000000000f1', 'Généralités sur le service public', 1),
 ('00000000-0000-4000-8000-0000000000a2', '00000000-0000-4000-8000-0000000000f1', 'Typologie des agents publics', 2),
 ('00000000-0000-4000-8000-0000000000a3', '00000000-0000-4000-8000-0000000000f1', 'Règles déontologiques', 3),
 ('00000000-0000-4000-8000-0000000000a4', '00000000-0000-4000-8000-0000000000f1', 'Valeurs éthiques', 4),
 ('00000000-0000-4000-8000-0000000000a5', '00000000-0000-4000-8000-0000000000f1', 'Discipline dans l''administration publique', 5);

INSERT INTO supports (id, formation_id, type, nom_fichier, url_blob, statut_conversion, nb_diapos, importe_par, converti_le) VALUES
 ('00000000-0000-4000-8000-0000000000b1', '00000000-0000-4000-8000-0000000000f1', 'pptx',
  'ETHIQUE_ET_DEONTOLOGIE_PERSONNELS_MAIRIE_DE_PORT_BOUET.pptx',
  'blob://formations/ethique/support.pptx', 'termine', 18, '00000000-0000-4000-8000-000000000002', now());

-- 18 diapos importées telles quelles (le PowerPoint ne contient pas de notes du présentateur)
INSERT INTO diapos (formation_id, module_id, support_id, ordre, type, numero_page_source, image_url, titre, mesurer_comprehension)
SELECT '00000000-0000-4000-8000-0000000000f1',
       CASE WHEN n = 3 THEN '00000000-0000-4000-8000-0000000000a1'::uuid
            WHEN n BETWEEN 4 AND 5 THEN '00000000-0000-4000-8000-0000000000a2'::uuid
            WHEN n BETWEEN 6 AND 7 THEN '00000000-0000-4000-8000-0000000000a3'::uuid
            WHEN n BETWEEN 8 AND 16 THEN '00000000-0000-4000-8000-0000000000a4'::uuid
            WHEN n = 17 THEN '00000000-0000-4000-8000-0000000000a5'::uuid END,
       '00000000-0000-4000-8000-0000000000b1', n, 'importee', n,
       format('blob://formations/ethique/s-%s.jpg', lpad(n::text, 2, '0')),
       t.titre, n <> 18
FROM unnest(ARRAY[
  'Éthique et déontologie dans le service public','Plan de la présentation','Généralités sur le service public',
  'Les agents publics','Les agents publics','Règles déontologiques','Règles déontologiques','Les valeurs éthiques',
  'Les valeurs éthiques','Principes et valeurs éthiques','Principes et valeurs éthiques','Principes et valeurs éthiques',
  'Principes et valeurs éthiques','Principes et valeurs éthiques','Principes et valeurs éthiques',
  'Principes et valeurs éthiques','La discipline','Merci pour votre aimable attention'
]) WITH ORDINALITY AS t(titre, n);

-- ---------------------------------------------------------------------
--  Activités (hors support)
-- ---------------------------------------------------------------------
INSERT INTO activites (id, formateur_id, formation_id, type, titre, duree_secondes) VALUES
 ('00000000-0000-4000-8000-0000000000c1', '00000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-0000000000f1', 'flash',     'Principe de mutabilité', 30),
 ('00000000-0000-4000-8000-0000000000c2', '00000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-0000000000f1', 'vrai_faux', 'Durée du contrat de l''agent contractuel', 20),
 ('00000000-0000-4000-8000-0000000000c3', '00000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-0000000000f1', 'quiz',      'Trois situations, quel principe ?', 180),
 ('00000000-0000-4000-8000-0000000000c4', '00000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-0000000000f1', 'ouverte',   'Valeur à appliquer dès demain', 90);

UPDATE activites a SET diapo_suggeree_id = d.id
FROM diapos d
WHERE d.formation_id = a.formation_id
  AND d.ordre = CASE a.id WHEN '00000000-0000-4000-8000-0000000000c1' THEN 3 WHEN '00000000-0000-4000-8000-0000000000c2' THEN 5
                          WHEN '00000000-0000-4000-8000-0000000000c3' THEN 15 ELSE 17 END;

INSERT INTO activite_questions (id, activite_id, ordre, enonce) VALUES
 ('00000000-0000-4000-8000-0000000000d1', '00000000-0000-4000-8000-0000000000c1', 1, 'Quel principe permet à l''Administration de modifier un contrat si l''intérêt général l''exige ?'),
 ('00000000-0000-4000-8000-0000000000d2', '00000000-0000-4000-8000-0000000000c2', 1, 'En général, le contrat d''un agent contractuel dure 2 ans maximum, renouvelable une fois.'),
 ('00000000-0000-4000-8000-0000000000d3', '00000000-0000-4000-8000-0000000000c3', 1, 'Un agent utilise le véhicule de service pour ses courses personnelles.'),
 ('00000000-0000-4000-8000-0000000000d4', '00000000-0000-4000-8000-0000000000c3', 2, 'Un agent sert en priorité les usagers qui partagent ses opinions.'),
 ('00000000-0000-4000-8000-0000000000d5', '00000000-0000-4000-8000-0000000000c3', 3, 'Un agent exécute les instructions de sa hiérarchie…'),
 ('00000000-0000-4000-8000-0000000000d6', '00000000-0000-4000-8000-0000000000c4', 1, 'Quelle valeur éthique allez-vous appliquer dès demain ?');

INSERT INTO activite_choix (question_id, ordre, libelle, est_correct) VALUES
 ('00000000-0000-4000-8000-0000000000d1', 1, 'La continuité', false),
 ('00000000-0000-4000-8000-0000000000d1', 2, 'La mutabilité', true),
 ('00000000-0000-4000-8000-0000000000d1', 3, 'L''égalité', false),
 ('00000000-0000-4000-8000-0000000000d1', 4, 'La neutralité', false),
 ('00000000-0000-4000-8000-0000000000d2', 1, 'Vrai', true),
 ('00000000-0000-4000-8000-0000000000d2', 2, 'Faux', false),
 ('00000000-0000-4000-8000-0000000000d3', 1, 'La courtoisie', false),
 ('00000000-0000-4000-8000-0000000000d3', 2, 'La probité et l''intégrité', true),
 ('00000000-0000-4000-8000-0000000000d3', 3, 'La mutabilité', false),
 ('00000000-0000-4000-8000-0000000000d4', 1, 'La neutralité et l''impartialité', true),
 ('00000000-0000-4000-8000-0000000000d4', 2, 'La continuité', false),
 ('00000000-0000-4000-8000-0000000000d4', 3, 'Le respect de la hiérarchie', false),
 ('00000000-0000-4000-8000-0000000000d5', 1, 'Dans tous les cas', false),
 ('00000000-0000-4000-8000-0000000000d5', 2, 'Dès lors qu''elles sont conformes aux lois et règlements', true),
 ('00000000-0000-4000-8000-0000000000d5', 3, 'Seulement si elles sont écrites', false);

-- Session planifiée (code de 6 caractères projeté à l'écran)
INSERT INTO sessions (id, formation_id, formateur_id, code_acces, titre_groupe, lieu, date_prevue) VALUES
 ('00000000-0000-4000-8000-0000000000e1', '00000000-0000-4000-8000-0000000000f1', '00000000-0000-4000-8000-000000000002',
  'PBETH1', 'Personnels de la Mairie de Port-Bouët', 'Mairie de Port-Bouët', now() + interval '1 day');

COMMIT;
