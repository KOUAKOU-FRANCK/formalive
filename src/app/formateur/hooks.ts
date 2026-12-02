"use client";

import { useEffect, useRef } from "react";
import useSWR from "swr";
import { fetcher } from "@/lib/client";
import { pollInterval, useSessionSignal } from "@/lib/useSessionSignal";
import type { TrainerState } from "@/lib/trainer-state";
import type { CurrentUser } from "@/lib/auth";

export type { TrainerState };

export function useMe() {
  return useSWR<CurrentUser>("/api/auth/me", fetcher, { revalidateOnFocus: false });
}

/**
 * Session courante du formateur.
 * Avec Supabase Realtime : rechargée à chaque changement signalé (+ secours toutes les 20 s).
 * Sans : interrogation régulière (`refreshInterval`).
 */
export function useCurrent(refreshInterval = 1500) {
  const live = useRef(false);
  const swr = useSWR<TrainerState | null>("/api/trainer/current", fetcher, {
    refreshInterval: () => pollInterval(live.current, refreshInterval),
  });
  const s = swr.data?.session;
  const code = s && (s.statut === "en_cours" || s.statut === "planifiee") ? s.code : null;
  const { mutate } = swr;
  const connected = useSessionSignal(code, () => mutate(), ["tous", "formateur"]);
  useEffect(() => {
    live.current = connected;
  }, [connected]);
  return swr;
}
