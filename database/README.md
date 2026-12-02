# FormaLive — Base de données PostgreSQL

Base conforme au cahier des charges v1.1 (hébergement Vercel, PostgreSQL via le Vercel Marketplace, par exemple Neon).
Testée sur PostgreSQL 16.

## Fichiers

| Fichier | Rôle |
|---|---|
| `schema.sql` | Tables, contraintes, index, triggers, vues du rapport, fonction de suppression des données |
| `seed.sql` | Données de démonstration : formation « Éthique et déontologie », 18 diapos, 4 activités, 1 session |
| `tests.sql` | Simulation d'une session et vérification des règles (tout est annulé à la fin) |

## Installation

```bash
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f schema.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f seed.sql       # facultatif
psql "$DATABASE_URL_TEST" -v ON_ERROR_STOP=1 -f tests.sql # sur une base de test
```

Sur Neon, `DATABASE_URL` se trouve dans les variables d'environnement du projet Vercel après l'ajout de la base.

## Utilisation avec Prisma (Next.js)

La base est la référence. Pour générer le schéma Prisma à partir d'elle :

```bash
npm i -D prisma && npm i @prisma/client
npx prisma init --datasource-provider postgresql
npx prisma db pull      # lit la base et écrit prisma/schema.prisma
npx prisma generate
```

## Les 16 tables

| Domaine | Tables |
|---|---|
| Comptes | `utilisateurs` (admin, formateur) |
| Contenu | `formations`, `modules`, `supports` (.pptx/.pdf importé), `diapos` |
| Activités | `activites`, `activite_questions`, `activite_choix` |
| Session | `sessions`, `participants` (sans compte, jeton haché) |
| Direct | `lancements_activite`, `reponses`, `meteo_comprehension`, `notes_participant`, `questions_salle`, `votes_questions` |
| Fin de session | `temoignages` |

## Règles du cahier garanties par la base

- Un témoignage ne peut pas être validé sans le consentement du participant (`ck_publication_consentie`), et le nom n'est affiché que s'il l'a accepté.
- Une seule activité en cours à la fois par session.
- Un participant ne répond qu'une fois par question ; un choix doit appartenir à la question (trigger), et `est_correcte` est calculé automatiquement.
- La météo de compréhension garde le dernier avis de chaque participant par diapo (UPSERT sur la clé primaire).
- Un code de session (6 caractères, majuscules et chiffres) n'est utilisé que par une session non terminée.
- Droit de suppression (loi n° 2013-450) : `SELECT fn_supprimer_participant('<id>');` efface ses réponses, notes, avis et témoignage.

## Vues pour le tableau de bord

| Vue | Écran |
|---|---|
| `v_meteo_diapo` | Jauge « Compréhension du groupe » et alerte au-delà du seuil (30 % par défaut) |
| `v_resultats_choix` | Barres A, B, C, D des activités |
| `v_reussite_question` | Taux de réussite par question |
| `v_synthese_session` | Rapport de session : présence, compréhension, satisfaction |
| `v_presence` | Feuille de présence |
| `v_temoignages_publics` | Page publique : seulement les témoignages consentis et validés |

## À faire côté application

- Hacher les mots de passe (bcrypt ou argon2) : les valeurs `A_REMPLACER_PAR_UN_HACHAGE` du `seed.sql` ne permettent pas de se connecter.
- Stocker dans `participants.jeton_hash` l'empreinte SHA-256 du jeton du participant, jamais le jeton lui-même.
- Remplacer les adresses `blob://…` du `seed.sql` par les vraies URL Vercel Blob après l'import du PowerPoint.
