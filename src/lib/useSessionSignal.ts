"use client";

import { useEffect, useRef, useState } from "react";
import type { RealtimeChannel, SupabaseClient } from "@supabase/supabase-js";
import { type Scope, channelName } from "./realtime-channel";

/**
 * Abonnement aux signaux temps réel d'une session (Supabase Realtime, Broadcast).
 *
 * - Un seul canal par session, partagé par tous les composants de la page.
 * - Le client Supabase est chargé à la demande (pas dans le bundle initial).
 * - Sans NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY : rien n'est
 *   ouvert et `connected` reste faux (les écrans gardent l'interrogation régulière).
 */
const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL;
const KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

type Listener = { scopes: Scope[]; onSignal: () => void; onStatus: (connected: boolean) => void };
type Entry = { channel?: RealtimeChannel; connected: boolean; listeners: Set<Listener> };

let clientPromise: Promise<SupabaseClient> | null = null;
const entries = new Map<string, Entry>();

function getClient() {
  clientPromise ??= import("@supabase/supabase-js").then(({ createClient }) =>
    createClient(URL_!, KEY!, { auth: { persistSession: false, autoRefreshToken: false } }),
  );
  return clientPromise;
}

function subscribe(code: string, listener: Listener) {
  const name = channelName(code);
  let entry = entries.get(name);
  if (!entry) {
    const created: Entry = { connected: false, listeners: new Set() };
    entry = created;
    entries.set(name, created);
    getClient().then((client) => {
      if (entries.get(name) !== created) return; // désabonné entre-temps
      created.channel = client
        .channel(name, { config: { broadcast: { self: false } } })
        .on("broadcast", { event: "maj" }, ({ payload }) => {
          const scope = (payload as { scope?: Scope })?.scope ?? "tous";
          created.listeners.forEach((l) => l.scopes.includes(scope) && l.onSignal());
        })
        .subscribe((status) => {
          const ok = status === "SUBSCRIBED";
          if (ok === created.connected) return;
          created.connected = ok;
          created.listeners.forEach((l) => {
            l.onStatus(ok);
            // À la (re)connexion, on recharge : un changement a pu être manqué
            if (ok) l.onSignal();
          });
        });
    });
  } else if (entry.connected) {
    listener.onStatus(true);
  }
  entry.listeners.add(listener);

  return () => {
    const e = entries.get(name);
    if (!e) return;
    e.listeners.delete(listener);
    if (e.listeners.size === 0) {
      entries.delete(name);
      if (e.channel) getClient().then((client) => client.removeChannel(e.channel!));
    }
  };
}

/**
 * Appelle `onSignal` quand la session change (au plus une fois toutes les 0,8 s).
 * Les participants écoutent la portée « tous » ; le formateur et la projection
 * écoutent aussi « formateur » (réponses, avis, inscriptions).
 * Renvoie `true` tant que la connexion temps réel est active.
 */
export function useSessionSignal(code: string | null | undefined, onSignal: () => void, scopes: Scope[]) {
  const [connected, setConnected] = useState(false);
  const cb = useRef(onSignal);
  useEffect(() => {
    cb.current = onSignal;
  }, [onSignal]);
  const scopesKey = scopes.join(",");

  useEffect(() => {
    if (!code || !URL_ || !KEY) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let last = 0;
    const fire = () => {
      if (timer) return; // un rechargement est déjà prévu
      const wait = Math.max(0, last + 800 - Date.now());
      timer = setTimeout(() => {
        timer = undefined;
        last = Date.now();
        cb.current();
      }, wait);
    };
    const unsubscribe = subscribe(code, {
      scopes: scopesKey.split(",") as Scope[],
      onSignal: fire,
      onStatus: setConnected,
    });
    return () => {
      clearTimeout(timer);
      unsubscribe();
      setConnected(false);
    };
  }, [code, scopesKey]);

  return connected;
}

/** Fréquence d'actualisation de secours selon l'état de la connexion temps réel */
export function pollInterval(connected: boolean, fallbackMs: number, realtimeMs = 20_000) {
  return connected ? realtimeMs : fallbackMs;
}
