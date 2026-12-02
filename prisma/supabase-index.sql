-- =====================================================================
--  FormaLive — index de performance (à ajouter aussi dans schema.sql)
--
--  ix_lancements_session : le tableau de bord du formateur lit toutes les
--  activités lancées d'une session (WHERE session_id = … ORDER BY lance_le DESC)
--  toutes les 1,5 s. Seul l'index partiel ux_lancement_en_cours existait
--  (activités en cours uniquement) : les activités terminées, qui forment
--  l'essentiel de la table au fil des sessions, n'étaient pas indexées.
--  Sert aussi à la suppression en cascade d'une session.
-- =====================================================================
CREATE INDEX IF NOT EXISTS ix_lancements_session ON lancements_activite (session_id, lance_le DESC);

-- ix_sessions_code : chaque participant retrouve sa session par son code à chaque
-- actualisation, y compris une session terminée (pour envoyer son témoignage).
-- L'index unique ux_sessions_code_actif ne couvre que les sessions planifiées / en cours.
CREATE INDEX IF NOT EXISTS ix_sessions_code ON sessions (code_acces);
