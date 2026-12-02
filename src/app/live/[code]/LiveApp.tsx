"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import useSWR from "swr";
import { ApiError, api, clearParticipantToken, getParticipantToken, setParticipantToken } from "@/lib/client";
import { Logo } from "@/components/Logo";
import { pollInterval, useSessionSignal } from "@/lib/useSessionSignal";
import { IconChevronRight } from "@/components/Icons";
import type { LiveState } from "./types";
import { LiveView } from "./LiveView";
import { FeedbackForm } from "./FeedbackForm";

// Le jeton vit dans le localStorage : on le relit à chaque changement signalé
const listeners = new Set<() => void>();
const subscribe = (cb: () => void) => {
  listeners.add(cb);
  return () => listeners.delete(cb);
};
const notify = () => listeners.forEach((l) => l());

export function LiveApp() {
  const { code: rawCode } = useParams<{ code: string }>();
  const code = rawCode.toUpperCase();
  const token = useSyncExternalStore(
    subscribe,
    () => getParticipantToken(code),
    () => null,
  );
  const [showFeedback, setShowFeedback] = useState(false);
  const live = useRef(false);

  const { data, error, mutate } = useSWR<LiveState>(
    token ? [`/api/live/${code}`, token] : null,
    async ([url, t]: [string, string]) => {
      const res = await fetch(url, { headers: { "x-participant-token": t }, cache: "no-store" });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new ApiError(body.error ?? "Erreur", res.status);
      return body;
    },
    // Temps réel : rechargement à chaque changement + secours toutes les 15 s
    // (sous les 30 s qui définissent un participant « connecté »). Sinon : 1,5 s.
    { refreshInterval: () => pollInterval(live.current, 1500, 15_000), revalidateOnFocus: true },
  );
  const connected = useSessionSignal(token && data ? code : null, () => mutate(), ["tous"]);
  useEffect(() => {
    live.current = connected;
  }, [connected]);

  // Jeton inconnu (participant supprimé, autre appareil…) : retour à l'écran d'inscription
  const unknownToken = error instanceof ApiError && error.status === 401;
  useEffect(() => {
    if (unknownToken) {
      clearParticipantToken(code);
      notify();
    }
  }, [unknownToken, code]);

  if (error instanceof ApiError && error.status === 404) {
    return <Message title="Session introuvable" text="Vérifiez le code affiché par le formateur." back />;
  }

  if (!token) {
    return (
      <NameStep
        code={code}
        onJoined={(t) => {
          setParticipantToken(code, t);
          notify();
        }}
      />
    );
  }

  if (!data) {
    return <Message title="Connexion à la session…" text={error ? "Nouvelle tentative en cours." : ""} />;
  }

  if (data.statut === "terminee" || data.statut === "annulee" || showFeedback) {
    return (
      <FeedbackForm
        state={data}
        token={token}
        onBack={data.statut === "terminee" ? undefined : () => setShowFeedback(false)}
        onSent={() => mutate()}
      />
    );
  }

  return <LiveView state={data} token={token} refresh={() => mutate()} onFeedback={() => setShowFeedback(true)} />;
}

function NameStep({ code, onJoined }: { code: string; onJoined: (token: string) => void }) {
  const [name, setName] = useState("");
  const [prenom, setPrenom] = useState("");
  const [telephone, setTelephone] = useState("");
  const [structure, setStructure] = useState("");
  const telOk = telephone.replace(/\D/g, "").length >= 8;
  const complet = name.trim() && prenom.trim() && telOk && structure.trim();
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const { data: info, error } = useSWR<{ titre: string; formateur: string; statut: string; titre_groupe: string | null }>(
    `/api/live/${code}`,
    (u: string) => fetch(u).then((r) => (r.ok ? r.json() : Promise.reject(r.status))),
  );

  if (error) {
    return <Message title="Session introuvable" text="Vérifiez le code affiché par le formateur." back />;
  }

  return (
    <main className="flex flex-1 items-center justify-center bg-gradient-to-br from-white via-[#f1f3fd] to-[#e6e9fb] p-4">
      <form
        className="card w-full max-w-md p-6 sm:p-8"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setErr("");
          try {
            const r = await api(`/api/live/${code}/join`, { nom: name, prenom, telephone, structure });
            onJoined(r.token);
          } catch (e) {
            setErr(e instanceof Error ? e.message : "Erreur");
          } finally {
            setBusy(false);
          }
        }}
      >
        <div className="text-center">
          <Logo size={36} />
        </div>
        <p className="mt-6 text-center text-sm font-medium tracking-wide text-brand-600 uppercase">
          Session {code}
        </p>
        <h1 className="mt-1 text-center text-2xl font-bold">{info?.titre ?? "…"}</h1>
        {info && <p className="mt-1 text-center text-muted">avec {info.formateur}</p>}

        {info && info.statut !== "planifiee" && info.statut !== "en_cours" ? (
          <p className="mt-6 rounded-lg bg-red-50 p-3 text-center text-bad">Cette session est terminée.</p>
        ) : (
          <>
            <p className="mt-8 mb-3 text-sm font-medium text-muted">Ces informations figurent sur la feuille de présence de la session.</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="prenom" className="label">
                  Prénom
                </label>
                <input
                  id="prenom"
                  className="input"
                  autoComplete="given-name"
                  value={prenom}
                  onChange={(e) => setPrenom(e.target.value)}
                  maxLength={120}
                  required
                  autoFocus
                />
              </div>
              <div>
                <label htmlFor="name" className="label">
                  Nom
                </label>
                <input
                  id="name"
                  className="input"
                  autoComplete="family-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  maxLength={120}
                  required
                />
              </div>
            </div>
            <label htmlFor="telephone" className="label mt-3">
              Numéro de téléphone
            </label>
            <input
              id="telephone"
              type="tel"
              inputMode="tel"
              className="input"
              placeholder="ex. 07 07 12 34 56"
              autoComplete="tel"
              value={telephone}
              onChange={(e) => setTelephone(e.target.value)}
              maxLength={30}
              required
            />
            <label htmlFor="structure" className="label mt-3">
              Organisation ou structure
            </label>
            <input
              id="structure"
              className="input"
              placeholder="ex. Mairie de Port-Bouët, service RH"
              autoComplete="organization"
              value={structure}
              onChange={(e) => setStructure(e.target.value)}
              maxLength={160}
              required
            />
            <p className="mt-3 text-xs text-muted">
              Aucun compte requis. Votre téléphone n&apos;est visible que du formateur, pour la feuille de présence.
            </p>
            {err && <p role="alert" className="mt-3 text-sm text-bad">{err}</p>}
            <button className="btn btn-primary mt-6 w-full py-3.5" disabled={busy || !complet}>
              Entrer dans la session <IconChevronRight />
            </button>
          </>
        )}
      </form>
    </main>
  );
}

function Message({ title, text, back }: { title: string; text?: string; back?: boolean }) {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
      <Logo size={36} />
      <h1 className="mt-6 text-xl font-semibold">{title}</h1>
      {text && <p className="text-muted">{text}</p>}
      {back && (
        <Link href="/rejoindre" className="btn btn-ghost mt-4">
          Saisir un autre code
        </Link>
      )}
    </main>
  );
}
