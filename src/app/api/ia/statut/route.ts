import type { NextRequest } from "next/server";
import { requireUser } from "@/lib/auth";
import { aiConfigured, aiProviderLabel } from "@/lib/ai";
import { json } from "@/lib/http";
import { storageConfigured } from "@/lib/storage";

/** Fonctions disponibles selon la configuration (pour adapter l'interface) */
export async function GET(req: NextRequest) {
  const { err } = await requireUser(req);
  if (err) return err;
  return json({ ia: aiConfigured(), fournisseur: aiProviderLabel(), stockage: storageConfigured() });
}
