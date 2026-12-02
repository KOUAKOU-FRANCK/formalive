-- =====================================================================
--  FormaLive — verrouillage de l'API publique de Supabase
--
--  Supabase expose automatiquement le schéma « public » via son API REST
--  (rôles anon / authenticated, avec la clé publique du projet).
--  FormaLive n'utilise pas cette API : l'application se connecte directement
--  à PostgreSQL. On ferme donc cet accès pour que personne ne puisse lire
--  les participants, réponses ou témoignages avec la clé publique.
--  Sans effet sur l'application (le rôle postgres n'est pas concerné).
--  À relancer sans risque : le script est idempotent.
-- =====================================================================
BEGIN;

-- 1. RLS activée sans aucune règle = aucun accès via l'API
DO $$
DECLARE t record;
BEGIN
  FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t.tablename);
  END LOOP;
END $$;

-- 2. Les vues s'exécutent avec les droits de l'appelant (sinon elles contournent la RLS)
DO $$
DECLARE v record;
BEGIN
  FOR v IN SELECT viewname FROM pg_views WHERE schemaname = 'public' LOOP
    EXECUTE format('ALTER VIEW public.%I SET (security_invoker = true)', v.viewname);
  END LOOP;
END $$;

-- 3. Retrait des droits des rôles de l'API (tables, vues, séquences, fonctions)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON ALL TABLES    IN SCHEMA public FROM anon, authenticated;
    REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon, authenticated;
    REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA public FROM anon, authenticated, public;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES    FROM anon, authenticated;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM anon, authenticated;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE EXECUTE ON FUNCTIONS FROM anon, authenticated, public;
  END IF;
END $$;

COMMIT;
