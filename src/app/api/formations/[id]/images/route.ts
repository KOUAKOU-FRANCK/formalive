import type { NextRequest } from "next/server";
import { randomUUID } from "crypto";
import { requireUser } from "@/lib/auth";
import { error, json, readJson, str } from "@/lib/http";
import { findOwnedFormation } from "@/lib/owned";
import { signedImageUpload, storageConfigured } from "@/lib/storage";

/**
 * Prépare l'envoi d'une image depuis l'éditeur de diapos.
 * L'image est réduite dans le navigateur (WebP, 1920 px max) puis envoyée directement au stockage.
 */
export async function POST(req: NextRequest, ctx: RouteContext<"/api/formations/[id]/images">) {
  const { id } = await ctx.params;
  const { user, err } = await requireUser(req);
  if (err) return err;
  if (!(await findOwnedFormation(user, id))) return error("Formation introuvable", 404);
  if (!storageConfigured()) return error("Stockage non configuré : utilisez un lien d'image (https://…)", 503);

  const ext = str((await readJson(req)).extension, 5).toLowerCase();
  if (!["webp", "png", "jpg", "jpeg", "gif"].includes(ext)) return error("Format d'image non pris en charge");
  try {
    return json(await signedImageUpload(`${id}/editeur/${randomUUID()}.${ext}`));
  } catch (e) {
    return error(`Stockage indisponible : ${e instanceof Error ? e.message : e}`, 502);
  }
}
