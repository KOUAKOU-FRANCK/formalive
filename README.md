# FormaLive

Application de formation en présentiel, interactive et en temps réel : le diaporama sur le téléphone de chaque participant, la météo de compréhension, les quiz et activités, les questions de la salle, et le suivi du formateur en direct.

En ligne : https://formalive.vercel.app

## Fonctionnalités

**Participants** (sans compte, par QR code ou code de session)
- Diaporama en direct, retour sur les diapos passées, notes personnelles
- Avis de compréhension par diapo : « Compris », « À revoir », « Perdu »
- Quiz, question flash, vrai/faux, question ouverte, auto-évaluation, avec correction personnelle
- Questions à la salle (anonymes si souhaité) avec votes
- Témoignage de fin de session (publié seulement avec accord et validation)

**Formateurs**
- Tableau de bord de session : diapo en cours et suivante, notes, minuteur, compréhension du groupe avec alerte, questions
- Activités en direct : bibliothèque, suggestions de questions par l'IA, résultats du groupe et de chaque participant
- Formations : import PowerPoint (.pptx), texte transformé en diaporama par l'IA, éditeur de diapos façon PowerPoint, export .pptx
- Écran de projection pour le vidéoprojecteur
- Feuille de présence A4 en PDF (et fiche vierge), rapport de session, modération des témoignages
- Comptes administrateur et formateur

## Technique

- Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4
- PostgreSQL (Supabase) avec Prisma 6 (adaptateur `pg`, jointures en une requête)
- Supabase Realtime (Broadcast) pour l'actualisation instantanée, Supabase Storage pour les fichiers
- Assistant IA : Google Gemini (offre gratuite) ou Claude (Anthropic)
- PDF : pdf-lib ; PowerPoint : jszip (import) et pptxgenjs (export)
- Déploiement : Vercel, région Francfort (`fra1`)

## Installation locale

```bash
npm install
cp .env.example .env   # puis renseigner les valeurs
npm run dev            # http://localhost:3000
```

### Base de données

Le schéma de référence est dans `database/schema.sql` (tables, contraintes, triggers, vues, droit de suppression).

```bash
npm run db:schema                          # crée le schéma
npm run db:seed                            # données de démonstration (facultatif)
npx prisma db execute --schema prisma/schema.prisma --file prisma/migration-mise-en-page.sql
npx prisma db execute --schema prisma/schema.prisma --file prisma/migration-participants.sql
npx prisma db execute --schema prisma/schema.prisma --file prisma/supabase-index.sql
npm run db:securite                        # Supabase : ferme l'accès public aux tables
```

Créer ou réinitialiser un compte :

```bash
npm run user:password -- admin@exemple.org "MotDePasse" "Nom" admin
npm run user:password -- formateur@exemple.org "MotDePasse"
npm run demo:maquette -- formateur@exemple.org   # formation de démonstration (facultatif)
```

## Déploiement (Vercel)

```bash
npx vercel login
npx vercel link
node scripts/vercel-env.mjs   # envoie les variables de .env à Vercel (sans les afficher)
npx vercel deploy --prod
```

## Sécurité

- Les fichiers `.env*` ne sont jamais versionnés ; seul `.env.example` (sans valeurs) l'est.
- Les tables Supabase sont fermées à l'API publique (`prisma/supabase-securite.sql`).
- Les jetons des participants sont stockés hachés (SHA-256) ; le téléphone n'est visible que du formateur.
