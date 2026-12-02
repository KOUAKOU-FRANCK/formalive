import type { NextRequest } from "next/server";
import { requireUser } from "@/lib/auth";
import { AiError, textToSlides } from "@/lib/ai";
import { error, int, json, readJson, str } from "@/lib/http";
import { findOwnedFormation } from "@/lib/owned";

export const maxDuration = 300;

const MAX_TEXTE = 150_000; // caractères (≈ 40 000 mots)

/**
 * Propose un diaporama à partir d'un texte (IA). Rien n'est enregistré :
 * le formateur relit la proposition puis l'ajoute via /diapos/lot.
 */
export async function POST(req: NextRequest, ctx: RouteContext<"/api/formations/[id]/ia/diapos">) {
  const { id } = await ctx.params;
  const { user, err } = await requireUser(req);
  if (err) return err;
  const formation = await findOwnedFormation(user, id);
  if (!formation) return error("Formation introuvable", 404);

  const body = await readJson(req);
  const texte = typeof body.texte === "string" ? body.texte.trim() : "";
  if (texte.length < 50) return error("Collez un texte d'au moins quelques phrases");
  if (texte.length > MAX_TEXTE) {
    return error(`Texte trop long (${texte.length.toLocaleString("fr-FR")} caractères, maximum ${MAX_TEXTE.toLocaleString("fr-FR")}). Découpez-le en plusieurs parties.`, 413);
  }
  const nb = int(body.nb_diapos);

  try {
    const diapos = await textToSlides({
      texte,
      formation,
      nbDiapos: nb && nb > 1 ? Math.min(nb, 40) : null,
      consignes: str(body.consignes, 1000) || null,
    });
    return json({ diapos });
  } catch (e) {
    if (e instanceof AiError) return error(e.message, e.status);
    throw e;
  }
}
