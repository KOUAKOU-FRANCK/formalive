"use client";

import { useState } from "react";
import { IconChevronLeft, IconLock, IconSend, IconStar } from "@/components/Icons";
import { LogoMark } from "@/components/Logo";
import { api } from "@/lib/client";
import type { LiveState } from "./types";

function Stars({ value, onChange, label, size = 34 }: { value: number; onChange: (n: number) => void; label: string; size?: number }) {
  return (
    <div className="flex items-center gap-1" role="radiogroup" aria-label={label}>
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          role="radio"
          aria-checked={value === n}
          aria-label={`${n} sur 5`}
          onClick={() => onChange(n)}
          className={n <= value ? "text-brand-500" : "text-brand-200"}
        >
          <IconStar size={size} filled={n <= value} />
        </button>
      ))}
    </div>
  );
}

/** Fin de session : « Partagez votre retour » (maquette page 5) */
export function FeedbackForm({
  state,
  token,
  onBack,
  onSent,
}: {
  state: LiveState;
  token: string;
  onBack?: () => void;
  onSent: () => void;
}) {
  const [note, setNote] = useState(0);
  const [contenu, setContenu] = useState(0);
  const [animation, setAnimation] = useState(0);
  const [organisation, setOrganisation] = useState(0);
  const [retiens, setRetiens] = useState("");
  const [appliquer, setAppliquer] = useState("");
  const [consent, setConsent] = useState(false);
  const [afficherNom, setAfficherNom] = useState(false);
  const [sent, setSent] = useState(false);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  if (state.statut === "annulee") {
    return <Done title="Session annulée" text="Cette session a été annulée par le formateur." />;
  }
  if (sent || (state.moi.temoignageEnvoye && !onBack)) {
    return (
      <Done
        title="Merci pour votre retour !"
        text="Il aidera à améliorer les prochaines sessions. Rien ne sera publié sans votre accord et la validation du formateur."
      />
    );
  }

  return (
    <main className="mx-auto w-full max-w-xl flex-1 px-4 pt-4 pb-10">
      <header className="flex items-center justify-between">
        {onBack ? (
          <button onClick={onBack} className="flex items-center gap-2 font-medium">
            <IconChevronLeft /> Retour à la session
          </button>
        ) : (
          <span className="flex items-center gap-2 font-medium">
            <LogoMark size={28} /> Fin de session
          </span>
        )}
        <span className="text-sm text-muted">{state.statut === "en_cours" ? "Session en cours" : "Session terminée"}</span>
      </header>

      <h1 className="mt-6 text-3xl font-bold">Partagez votre retour</h1>
      <p className="mt-2 text-muted">Vos retours sont précieux pour faire progresser les formations.</p>

      <form
        className="mt-6 space-y-4"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setErr("");
          try {
            await api(
              `/api/live/${state.code}/temoignage`,
              {
                note_globale: note,
                note_contenu: contenu || null,
                note_animation: animation || null,
                note_organisation: organisation || null,
                ce_que_je_retiens: retiens,
                ce_que_je_vais_appliquer: appliquer,
                consentement_publication: consent,
                afficher_nom: consent && afficherNom,
              },
              "POST",
              { "x-participant-token": token },
            );
            setSent(true);
            onSent();
          } catch (e) {
            setErr(e instanceof Error ? e.message : "Erreur");
          } finally {
            setBusy(false);
          }
        }}
      >
        <div className="card p-4">
          <p className="font-semibold">Ma note pour cette session</p>
          <div className="mt-2 flex items-center gap-4">
            <Stars value={note} onChange={setNote} label="Note globale" />
            <span className="text-xl font-semibold">{note || "–"} / 5</span>
          </div>
          <details className="mt-3 text-sm">
            <summary className="cursor-pointer text-brand-600">Noter en détail (facultatif)</summary>
            <div className="mt-3 space-y-2">
              {[
                ["Contenu", contenu, setContenu],
                ["Animation", animation, setAnimation],
                ["Organisation", organisation, setOrganisation],
              ].map(([label, v, set]) => (
                <div key={label as string} className="flex items-center justify-between">
                  <span>{label as string}</span>
                  <Stars value={v as number} onChange={set as (n: number) => void} label={label as string} size={24} />
                </div>
              ))}
            </div>
          </details>
        </div>

        <div className="card p-4">
          <label htmlFor="retiens" className="font-semibold">
            Ce que je retiens
          </label>
          <textarea id="retiens" className="input mt-2 bg-canvas" rows={3} maxLength={1000} value={retiens} onChange={(e) => setRetiens(e.target.value)} />
        </div>
        <div className="card p-4">
          <label htmlFor="appliquer" className="font-semibold">
            Ce que je vais appliquer
          </label>
          <textarea id="appliquer" className="input mt-2 bg-canvas" rows={3} maxLength={1000} value={appliquer} onChange={(e) => setAppliquer(e.target.value)} />
        </div>

        <div className="space-y-3 rounded-2xl bg-brand-50 p-4">
          <p className="flex items-start gap-3 text-brand-700">
            <IconLock size={22} className="mt-0.5 shrink-0" />
            Rien ne sera publié sans votre accord et la validation du formateur.
          </p>
          <label className="flex items-start gap-3 text-sm">
            <input type="checkbox" className="mt-1" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
            J&apos;accepte que mon témoignage soit publié après validation.
          </label>
          <label className={`flex items-start gap-3 text-sm ${consent ? "" : "opacity-50"}`}>
            <input
              type="checkbox"
              className="mt-1"
              disabled={!consent}
              checked={consent && afficherNom}
              onChange={(e) => setAfficherNom(e.target.checked)}
            />
            Afficher mon nom ({state.moi.nom}) avec le témoignage.
          </label>
        </div>

        {err && <p role="alert" className="text-sm text-bad">{err}</p>}
        <button className="btn btn-primary w-full py-4 text-lg" disabled={busy || !note}>
          <IconSend /> {busy ? "Envoi…" : "Envoyer mon témoignage"}
        </button>
      </form>
    </main>
  );
}

function Done({ title, text }: { title: string; text: string }) {
  return (
    <main className="flex flex-1 flex-col items-center justify-center p-6 text-center">
      <LogoMark size={56} />
      <h1 className="mt-6 text-2xl font-bold">{title}</h1>
      <p className="mt-2 max-w-sm text-muted">{text}</p>
    </main>
  );
}
