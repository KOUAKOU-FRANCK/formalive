/** Nom affiché d'un participant : « Prénom Nom » (les anciens participants n'ont qu'un nom) */
export function fullName(p: { prenom?: string | null; nom: string }) {
  return [p.prenom, p.nom].filter((x) => x && x.trim()).join(" ").trim() || p.nom;
}

/**
 * Numéro de téléphone : chiffres, espaces, points, tirets, parenthèses et « + » initial ;
 * de 8 à 15 chiffres (numéros ivoiriens à 10 chiffres, numéros internationaux).
 */
export function cleanPhone(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const t = v.trim().replace(/\s+/g, " ");
  if (!t) return null;
  if (!/^\+?[\d\s.\-()]+$/.test(t)) return null;
  const digits = t.replace(/\D/g, "");
  if (digits.length < 8 || digits.length > 15) return null;
  return t.slice(0, 30);
}
