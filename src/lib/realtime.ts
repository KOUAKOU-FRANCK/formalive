import { after } from "next/server";

/**
 * Signal temps réel (Supabase Realtime, mode Broadcast).
 *
 * Le serveur publie seulement « quelque chose a changé » sur le canal de la session,
 * sans aucune donnée : les écrans rechargent alors l'état via l'API habituelle,
 * qui garde ses contrôles d'accès. Les tables restent fermées à la clé publique.
 *
 * Portées :
 *  - "tous"      : concerne aussi les participants (diapo, activité, questions…)
 *  - "formateur" : utile seulement au formateur et à l'écran de projection
 *                  (inscriptions, avis de compréhension, réponses, témoignages)
 *
 * Sans configuration Supabase, ne fait rien : les écrans continuent de
 * s'actualiser par interrogation régulière.
 */
import { type Scope, channelName } from "./realtime-channel";

export { channelName, type Scope };

export function realtimeConfigured() {
  return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && serverKey());
}

function serverKey() {
  // Clé secrète si disponible (côté serveur uniquement), sinon la clé publique
  return process.env.SUPABASE_SECRET_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
}

export async function broadcast(code: string, scope: Scope) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = serverKey();
  if (!url || !key || !code) return;
  try {
    const res = await fetch(`${url}/realtime/v1/api/broadcast`, {
      method: "POST",
      headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        messages: [{ topic: channelName(code), event: "maj", payload: { scope, t: Date.now() }, private: false }],
      }),
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) console.warn(`[realtime] diffusion refusée (${res.status})`);
  } catch (e) {
    console.warn("[realtime] diffusion impossible :", e instanceof Error ? e.message : e);
  }
}

/** Planifie le signal après l'envoi de la réponse (n'ajoute aucun délai) */
export function notify(code: string | null | undefined, scope: Scope) {
  if (!code || !realtimeConfigured()) return;
  try {
    after(() => broadcast(code, scope));
  } catch {
    // Hors d'une requête Next (script, test) : envoi direct, sans attendre
    void broadcast(code, scope);
  }
}
