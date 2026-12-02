import type { NextRequest } from "next/server";
import sharp from "sharp";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { toContenu } from "@/lib/ai";
import { canReplace, insertDiapos, type Mode } from "@/lib/diapos-batch";
import { error, json, str } from "@/lib/http";
import { findOwnedFormation } from "@/lib/owned";
import { PptxError, parsePptx } from "@/lib/pptx";
import { BUCKET_SUPPORTS, downloadSupport, storageConfigured, uploadImage, uploadSupport } from "@/lib/storage";

export const maxDuration = 300;

const MAX_DIRECT = 25 * 1024 * 1024; // envoi direct (sans stockage) : 25 Mo

/** Réduit les images pour l'affichage sur téléphone et vidéoprojecteur (WebP, 1600 px max) */
async function optimize(data: Buffer) {
  try {
    return { body: await sharp(data).rotate().resize({ width: 1600, height: 1600, fit: "inside", withoutEnlargement: true }).webp({ quality: 80 }).toBuffer(), type: "image/webp", ext: "webp" };
  } catch {
    return null; // format non pris en charge (ex. EMF) : image ignorée
  }
}

/**
 * Importe un PowerPoint dans la formation (F2.1 / F2.2) :
 * titres, textes, notes du présentateur et image principale de chaque diapo.
 * - avec stockage : JSON { path, nom_fichier, mode } (fichier déjà envoyé au stockage)
 * - sans stockage : formulaire multipart { fichier, mode } (images non conservées)
 */
export async function POST(req: NextRequest, ctx: RouteContext<"/api/formations/[id]/import">) {
  const { id } = await ctx.params;
  const { user, err } = await requireUser(req);
  if (err) return err;
  if (!(await findOwnedFormation(user, id))) return error("Formation introuvable", 404);

  let buf: Buffer;
  let nom: string;
  let mode: Mode;
  let blobUrl = "";
  const stockage = storageConfigured();

  if (req.headers.get("content-type")?.includes("multipart/form-data")) {
    const form = await req.formData();
    const file = form.get("fichier");
    if (!(file instanceof File)) return error("Fichier manquant");
    if (file.size > MAX_DIRECT) return error("Fichier trop volumineux (25 Mo maximum sans stockage configuré)", 413);
    nom = file.name;
    mode = form.get("mode") === "remplacer" ? "remplacer" : "ajouter";
    buf = Buffer.from(await file.arrayBuffer());
    if (stockage) blobUrl = await uploadSupport(`${id}/${Date.now()}-${nom.replace(/[^\w.-]+/g, "_")}`, buf, file.type || "application/octet-stream");
  } else {
    if (!stockage) return error("Stockage non configuré", 503);
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const path = str(body.path, 500);
    nom = str(body.nom_fichier, 255) || path.split("/").pop() || "presentation.pptx";
    mode = body.mode === "remplacer" ? "remplacer" : "ajouter";
    if (!path.startsWith(`${id}/`)) return error("Chemin de fichier invalide");
    try {
      buf = await downloadSupport(path);
    } catch {
      return error("Fichier introuvable dans le stockage : recommencez l'envoi", 404);
    }
    blobUrl = `supabase://${BUCKET_SUPPORTS}/${path}`;
  }

  if (!/\.pptx$/i.test(nom)) return error("Seuls les fichiers PowerPoint .pptx sont acceptés");
  if (mode === "remplacer" && !(await canReplace(id))) {
    return error("Cette formation a déjà été utilisée en session : les diapos ne peuvent qu'être ajoutées. Dupliquez-la pour repartir de zéro.", 409);
  }

  const support = await prisma.supports.create({
    data: {
      formation_id: id,
      type: "pptx",
      nom_fichier: nom.slice(0, 255),
      url_blob: blobUrl,
      taille_octets: BigInt(buf.length),
      statut_conversion: "en_cours",
      importe_par: user.id,
    },
  });

  try {
    const slides = await parsePptx(buf);
    if (!slides.length) throw new PptxError("Toutes les diapos de ce fichier sont masquées ou vides.");

    // Images : optimisées puis envoyées en parallèle (4 à la fois)
    const urls = new Map<number, string>();
    let imagesIgnorees = 0;
    if (stockage) {
      const queue = slides.filter((s) => s.image);
      for (let i = 0; i < queue.length; i += 4) {
        await Promise.all(
          queue.slice(i, i + 4).map(async (s) => {
            const img = await optimize(s.image!.data);
            if (!img) return imagesIgnorees++;
            const url = await uploadImage(`${id}/${support.id}/diapo-${s.numero}.${img.ext}`, img.body, img.type);
            urls.set(s.numero, url);
          }),
        );
      }
    } else {
      imagesIgnorees = slides.filter((s) => s.image).length;
    }

    const result = await insertDiapos(
      id,
      slides.map((s, i) => ({
        titre: s.titre || null,
        contenu: toContenu({ introduction: s.introduction, points: s.points }) || null,
        image_url: urls.get(s.numero) ?? null,
        notes_presentateur: s.notes || null,
        // Pas de mesure de compréhension sur la diapo de titre
        mesurer_comprehension: i > 0,
        support_id: support.id,
        numero_page_source: s.numero,
      })),
      mode,
    );

    await prisma.supports.update({
      where: { id: support.id },
      data: {
        statut_conversion: "termine",
        nb_diapos: slides.length,
        converti_le: new Date(),
        message_erreur: imagesIgnorees ? `${imagesIgnorees} image(s) non importée(s)` : null,
      },
    });
    return json({ ...result, images: urls.size, imagesIgnorees, stockage }, { status: 201 });
  } catch (e) {
    const message = e instanceof PptxError ? e.message : "Erreur pendant la lecture du PowerPoint";
    if (!(e instanceof PptxError)) console.error(e);
    await prisma.supports.update({
      where: { id: support.id },
      data: { statut_conversion: "erreur", message_erreur: message },
    });
    return error(message, e instanceof PptxError ? 422 : 500);
  }
}
