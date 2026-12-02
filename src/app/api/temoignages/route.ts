import { json } from "@/lib/http";
import { getPublicTestimonials } from "@/lib/public-testimonials";

/** Témoignages publics (F7.5) : uniquement consentis ET validés (mis en cache côté serveur) */
export async function GET() {
  return json(await getPublicTestimonials());
}
