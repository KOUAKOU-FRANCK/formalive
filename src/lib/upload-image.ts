"use client";

import { api } from "./client";

/** Réduit une image dans le navigateur (WebP, côté le plus long ≤ max px) */
async function resize(file: File, max = 1920): Promise<Blob> {
  if (file.type === "image/gif") return file; // conserve les animations
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bmp.width * scale);
    canvas.height = Math.round(bmp.height * scale);
    canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    bmp.close();
    return await new Promise<Blob>((res) => canvas.toBlob((b) => res(b ?? file), "image/webp", 0.85));
  } catch {
    return file;
  }
}

/**
 * Envoie une image de diapo au stockage et renvoie son URL publique.
 * Le fichier part directement du navigateur vers Supabase (URL signée fournie par le serveur).
 */
export async function uploadSlideImage(formationId: string, file: File): Promise<string> {
  if (!file.type.startsWith("image/")) throw new Error("Choisissez une image (JPG, PNG, WebP ou GIF).");
  if (file.size > 25 * 1024 * 1024) throw new Error("Image trop lourde (25 Mo maximum).");
  const blob = await resize(file);
  const ext = blob.type === "image/webp" ? "webp" : (file.name.split(".").pop() ?? "png").toLowerCase();
  const up: { path: string; token: string; bucket: string; publicUrl: string } = await api(
    `/api/formations/${formationId}/images`,
    { extension: ext },
  );
  const { createClient } = await import("@supabase/supabase-js");
  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { persistSession: false },
  });
  const { error } = await sb.storage.from(up.bucket).uploadToSignedUrl(up.path, up.token, blob, {
    contentType: blob.type || file.type,
  });
  if (error) throw new Error(`Envoi impossible : ${error.message}`);
  return up.publicUrl;
}
