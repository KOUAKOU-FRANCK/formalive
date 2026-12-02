import type { NextRequest } from "next/server";
import { randomUUID } from "crypto";
import { requireUser } from "@/lib/auth";
import { error, json, readJson, str } from "@/lib/http";
import { findOwnedFormation } from "@/lib/owned";
import { signedUpload, storageConfigured } from "@/lib/storage";

/** Prépare l'envoi direct du PowerPoint du navigateur vers le stockage (évite la limite de taille de Vercel) */
export async function POST(req: NextRequest, ctx: RouteContext<"/api/formations/[id]/import/upload-url">) {
  const { id } = await ctx.params;
  const { user, err } = await requireUser(req);
  if (err) return err;
  if (!(await findOwnedFormation(user, id))) return error("Formation introuvable", 404);
  if (!storageConfigured()) return error("Stockage non configuré", 503);

  const nom = str((await readJson(req)).nom_fichier, 255);
  if (!/\.pptx$/i.test(nom)) return error("Seuls les fichiers PowerPoint .pptx sont acceptés");
  const safe = nom.replace(/[^\w.-]+/g, "_").slice(-100);
  try {
    return json(await signedUpload(`${id}/${randomUUID()}-${safe}`));
  } catch (e) {
    return error(`Stockage indisponible : ${e instanceof Error ? e.message : e}`, 502);
  }
}
