import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";

export function json<T>(data: T, init?: ResponseInit) {
  return NextResponse.json(data, init);
}

export function error(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

export async function readJson<T = Record<string, unknown>>(req: Request): Promise<T> {
  try {
    return (await req.json()) as T;
  } catch {
    return {} as T;
  }
}

export function str(v: unknown, max = 2000): string {
  return typeof v === "string" ? v.trim().slice(0, max) : "";
}

export function optStr(v: unknown, max = 2000): string | null {
  return str(v, max) || null;
}

export function int(v: unknown): number | null {
  const n = Number(v);
  return v !== null && v !== "" && Number.isInteger(n) ? n : null;
}

/** Message lisible pour les contraintes de la base (CHECK, UNIQUE, triggers) */
export function dbError(e: unknown, fallback = "Opération refusée par la base de données") {
  if (e instanceof Prisma.PrismaClientKnownRequestError) {
    if (e.code === "P2002") return error("Cet élément existe déjà", 409);
    if (e.code === "P2003") return error("Élément utilisé ailleurs : suppression impossible", 409);
    if (e.code === "P2025") return error("Élément introuvable", 404);
  }
  const msg = e instanceof Error ? e.message : "";
  if (msg.includes("ck_publication_consentie")) {
    return error("Impossible de valider : le participant n'a pas accepté la publication", 409);
  }
  if (msg.includes("ck_nom_consenti")) {
    return error("Le nom ne peut être affiché sans accord de publication", 409);
  }
  if (msg.includes("ux_lancement_en_cours")) {
    return error("Une activité est déjà en cours dans cette session", 409);
  }
  if (msg.includes("ux_sessions_code_actif")) return error("Ce code de session est déjà utilisé", 409);
  if (msg.includes("ck_diapo_contenu")) {
    return error("Une diapo doit avoir un titre, un contenu ou une image", 400);
  }
  if (msg.includes("appartient pas")) return error("Choix invalide pour cette question", 400);
  console.error(e);
  return error(fallback, 500);
}
