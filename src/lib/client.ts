"use client";

export class ApiError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

async function handle(res: Response) {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(data?.error ?? "Erreur inattendue", res.status);
  return data;
}

export const fetcher = (url: string) => fetch(url, { cache: "no-store" }).then(handle);

export function api(url: string, body?: unknown, method = "POST", headers: Record<string, string> = {}) {
  return fetch(url, {
    method,
    headers: { "Content-Type": "application/json", ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  }).then(handle);
}

// ---- Participant : jeton stocké sur l'appareil, par code de session ----
const key = (code: string) => `formalive:participant:${code.toUpperCase()}`;

export function getParticipantToken(code: string): string | null {
  try {
    return localStorage.getItem(key(code));
  } catch {
    return null;
  }
}

export function setParticipantToken(code: string, token: string) {
  try {
    localStorage.setItem(key(code), token);
  } catch {
    /* stockage indisponible (navigation privée) */
  }
}

export function clearParticipantToken(code: string) {
  try {
    localStorage.removeItem(key(code));
  } catch {
    /* ignore */
  }
}

export function formatClock(totalSec: number) {
  const s = Math.max(0, Math.floor(totalSec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const mm = String(m).padStart(2, "0");
  const ss = String(sec).padStart(2, "0");
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

export function formatTime(date: string | Date) {
  return new Date(date).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
}
