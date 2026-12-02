import { cacheLife, cacheTag, revalidateTag } from "next/cache";
import { prisma } from "./db";

/** Étiquette du cache des témoignages publics */
export const TESTIMONIALS_TAG = "temoignages-publics";

/**
 * Témoignages publics (vue v_temoignages_publics : consentis ET validés).
 * Données publiques, identiques pour tous les visiteurs : mises en cache côté serveur
 * (page d'accueil et page Témoignages) et invalidées à chaque modération.
 */
export async function getPublicTestimonials() {
  "use cache";
  cacheLife("minutes");
  cacheTag(TESTIMONIALS_TAG);
  const rows = await prisma.$queryRaw<
    {
      id: string; formation: string; date_session: Date | null; auteur: string;
      note_globale: number; ce_que_je_retiens: string | null;
      ce_que_je_vais_appliquer: string | null; mis_en_avant: boolean;
    }[]
  >`SELECT * FROM v_temoignages_publics ORDER BY mis_en_avant DESC, date_session DESC NULLS LAST LIMIT 100`;
  return rows.map((r) => ({ ...r, date_session: r.date_session ? new Date(r.date_session).toISOString() : null }));
}

/** À appeler après toute modification d'un témoignage (modération, envoi, suppression) */
export function invalidatePublicTestimonials() {
  try {
    // Expiration immédiate : un témoignage validé doit apparaître dès la requête suivante
    revalidateTag(TESTIMONIALS_TAG, { expire: 0 });
  } catch {
    /* hors d'une requête Next (script) : rien à invalider */
  }
}
