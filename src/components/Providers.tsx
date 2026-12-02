"use client";

import { SWRConfig } from "swr";

/**
 * Réglages communs des requêtes de données (SWR) :
 * - les données déjà chargées restent affichées pendant l'actualisation (pas de clignotement) ;
 * - les appels identiques rapprochés sont fusionnés ;
 * - pas d'actualisation quand l'onglet est caché (comportement par défaut de SWR).
 */
export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <SWRConfig
      value={{
        keepPreviousData: true,
        dedupingInterval: 1000,
        focusThrottleInterval: 5000,
        errorRetryCount: 5,
        // Les 401/404 ne se corrigent pas en réessayant
        onErrorRetry: (err, _key, _config, revalidate, { retryCount }) => {
          const status = (err as { status?: number })?.status;
          if (status === 401 || status === 403 || status === 404) return;
          if (retryCount >= 5) return;
          setTimeout(() => revalidate({ retryCount }), Math.min(1000 * 2 ** retryCount, 10_000));
        },
      }}
    >
      {children}
    </SWRConfig>
  );
}
