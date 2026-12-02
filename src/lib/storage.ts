import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Stockage des fichiers (Supabase Storage), côté serveur uniquement (clé secrète).
 * - formalive-supports (privé) : fichiers PowerPoint d'origine ;
 * - formalive-diapos (public)  : images des diapos, affichées aux participants.
 */
export const BUCKET_SUPPORTS = "formalive-supports";
export const BUCKET_IMAGES = "formalive-diapos";

export function storageConfigured() {
  return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SECRET_KEY);
}

let admin: SupabaseClient | null = null;
let ready: Promise<void> | null = null;

function client() {
  if (!storageConfigured()) throw new Error("Stockage non configuré (SUPABASE_SECRET_KEY manquante)");
  admin ??= createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return admin;
}

/** Crée les deux compartiments au premier usage s'ils n'existent pas */
function ensureBuckets() {
  ready ??= (async () => {
    const s = client().storage;
    // Fichiers d'origine : limite du projet Supabase (50 Mo sur l'offre gratuite)
    for (const [name, isPublic, limit] of [
      [BUCKET_SUPPORTS, false, undefined],
      [BUCKET_IMAGES, true, "10MB"],
    ] as const) {
      const { error } = await s.getBucket(name);
      if (error) {
        const { error: e2 } = await s.createBucket(name, { public: isPublic, ...(limit ? { fileSizeLimit: limit } : {}) });
        if (e2 && !/already exists/i.test(e2.message)) throw new Error(`Compartiment ${name} : ${e2.message}`);
      }
    }
  })().catch((e) => {
    ready = null;
    throw e;
  });
  return ready;
}

/** URL d'envoi signée : le navigateur envoie le fichier directement au stockage (pas de limite Vercel) */
export async function signedUpload(path: string) {
  await ensureBuckets();
  const { data, error } = await client().storage.from(BUCKET_SUPPORTS).createSignedUploadUrl(path);
  if (error || !data) throw new Error(error?.message ?? "URL d'envoi indisponible");
  return { path: data.path, token: data.token, bucket: BUCKET_SUPPORTS };
}

export async function downloadSupport(path: string) {
  await ensureBuckets();
  const { data, error } = await client().storage.from(BUCKET_SUPPORTS).download(path);
  if (error || !data) throw new Error(error?.message ?? "Fichier introuvable dans le stockage");
  return Buffer.from(await data.arrayBuffer());
}

export async function uploadSupport(path: string, body: Buffer, contentType: string) {
  await ensureBuckets();
  const { error } = await client().storage.from(BUCKET_SUPPORTS).upload(path, body, { contentType, upsert: true });
  if (error) throw new Error(error.message);
  return `supabase://${BUCKET_SUPPORTS}/${path}`;
}

/** Envoie une image de diapo et renvoie son URL publique */
export async function uploadImage(path: string, body: Buffer, contentType: string) {
  await ensureBuckets();
  const s = client().storage.from(BUCKET_IMAGES);
  const { error } = await s.upload(path, body, { contentType, upsert: true, cacheControl: "31536000" });
  if (error) throw new Error(error.message);
  return s.getPublicUrl(path).data.publicUrl;
}

/** URL d'envoi signée vers les images publiques des diapos (images ajoutées dans l'éditeur) */
export async function signedImageUpload(path: string) {
  await ensureBuckets();
  const s = client().storage.from(BUCKET_IMAGES);
  const { data, error } = await s.createSignedUploadUrl(path);
  if (error || !data) throw new Error(error?.message ?? "URL d'envoi indisponible");
  return { path: data.path, token: data.token, bucket: BUCKET_IMAGES, publicUrl: s.getPublicUrl(data.path).data.publicUrl };
}
