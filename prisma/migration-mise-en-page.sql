-- =====================================================================
--  FormaLive — éditeur de diapos (mise en page libre, façon PowerPoint)
--
--  Colonne facultative : quand elle est renseignée, la diapo s'affiche à partir
--  de ses éléments (zones de texte, images, formes positionnés librement).
--  Sinon, l'affichage automatique actuel (titre / contenu / image) est conservé.
--  titre et contenu restent tenus à jour (texte extrait) pour la recherche,
--  l'export et l'assistant IA.
-- =====================================================================
ALTER TABLE diapos ADD COLUMN IF NOT EXISTS mise_en_page jsonb;

COMMENT ON COLUMN diapos.mise_en_page IS
  'Mise en page libre (éditeur) : {"version":1,"fond":{...},"elements":[{type,x,y,w,h,...}]} — positions en % de la diapo';
