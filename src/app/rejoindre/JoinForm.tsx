"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Logo } from "@/components/Logo";
import { IconChevronRight, IconHash, IconQr, IconUserOff } from "@/components/Icons";
import { ApiError, fetcher, getParticipantToken } from "@/lib/client";
import { QrScanner } from "./QrScanner";

export function JoinForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [code, setCode] = useState((params.get("code") ?? "").toUpperCase());
  const [errorMsg, setErrorMsg] = useState("");
  const [loading, setLoading] = useState(false);
  const [scanning, setScanning] = useState(false);

  async function go(raw: string) {
    const c = raw.replace(/\s+/g, "").toUpperCase();
    if (!c) {
      setErrorMsg("Saisissez le code affiché par le formateur.");
      return;
    }
    setLoading(true);
    setErrorMsg("");
    try {
      const s = await fetcher(`/api/live/${encodeURIComponent(c)}`);
      if ((s.statut === "terminee" || s.statut === "annulee") && !getParticipantToken(s.code)) {
        setErrorMsg("Cette session est terminée.");
        return;
      }
      router.push(`/live/${s.code}`);
    } catch (e) {
      setErrorMsg(e instanceof ApiError ? e.message : "Connexion impossible, réessayez.");
    } finally {
      setLoading(false);
    }
  }

  function onScan(text: string) {
    setScanning(false);
    // Le QR code contient l'URL /rejoindre?code=XXXX ou /live/XXXX, ou le code seul
    const m = text.match(/[?&]code=([A-Za-z0-9]+)/) ?? text.match(/\/live\/([A-Za-z0-9]+)/);
    const c = m ? m[1] : text.trim();
    setCode(c.toUpperCase());
    go(c);
  }

  return (
    <main className="flex flex-1 bg-gradient-to-br from-white via-[#f1f3fd] to-[#e6e9fb]">
      <div className="mx-auto grid w-full max-w-6xl items-center gap-10 px-4 py-8 lg:grid-cols-[1fr_440px]">
        {/* Colonne de présentation (écrans larges) */}
        <section className="hidden lg:block">
          <Logo size={40} />
          <h1 className="mt-12 text-6xl leading-[1.02] font-bold tracking-tight">
            Rejoindre
            <br />
            une session
          </h1>
          <p className="mt-6 max-w-md text-2xl text-muted">
            Accédez facilement à votre formation, en quelques secondes.
          </p>
          <span className="mt-6 block h-1 w-16 rounded-full bg-brand-500" />
          <div className="mt-10 flex max-w-lg items-center gap-5 rounded-2xl bg-brand-50 p-5">
            <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-brand-100 text-brand-600">
              <IconUserOff size={32} />
            </span>
            <div>
              <p className="text-lg font-semibold">Aucun compte requis</p>
              <p className="text-muted">
                Rejoignez une session sans créer de compte, simplement et rapidement.
              </p>
            </div>
          </div>
        </section>

        {/* Carte « mobile » */}
        <section className="card mx-auto w-full max-w-md p-6 sm:p-8">
          <div className="text-center">
            <Logo size={38} />
            <p className="mt-4 text-lg text-muted">Rejoindre une session</p>
          </div>

          <button
            type="button"
            onClick={() => setScanning(true)}
            className="mt-8 flex w-full items-center gap-4 rounded-2xl border border-line p-4 text-left transition hover:border-brand-300 hover:bg-brand-50/40"
          >
            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-brand-100 text-brand-600">
              <IconQr size={28} />
            </span>
            <span className="flex-1">
              <span className="block font-semibold">Scanner le QR code</span>
              <span className="mt-0.5 block text-sm text-muted">
                Scannez le QR code affiché par le formateur pour rejoindre directement la session.
              </span>
            </span>
            <IconChevronRight className="text-muted" />
          </button>

          <div className="my-5 flex items-center gap-3 text-sm text-muted">
            <span className="h-px flex-1 bg-line" /> ou <span className="h-px flex-1 bg-line" />
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              go(code);
            }}
          >
            <div className="rounded-2xl border border-line p-4">
              <div className="flex items-center gap-4">
                <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-brand-100 text-brand-600">
                  <IconHash size={28} />
                </span>
                <span>
                  <span className="block font-semibold">Saisir le code</span>
                  <span className="mt-0.5 block text-sm text-muted">
                    Entrez le code de la session affiché à l&apos;écran par le formateur.
                  </span>
                </span>
              </div>
              <label htmlFor="code" className="sr-only">
                Code de session
              </label>
              <input
                id="code"
                className="input mt-4 text-center font-mono text-2xl tracking-[0.3em] uppercase placeholder:font-sans placeholder:text-base placeholder:tracking-normal"
                placeholder="Code de session"
                autoComplete="off"
                autoCapitalize="characters"
                maxLength={6}
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
              />
            </div>

            {errorMsg && (
              <p role="alert" className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-bad">
                {errorMsg}
              </p>
            )}

            <button type="submit" disabled={loading} className="btn btn-primary mt-6 w-full py-4 text-lg">
              {loading ? "Recherche…" : "Rejoindre"} <IconChevronRight />
            </button>
          </form>
        </section>
      </div>

      {scanning && <QrScanner onResult={onScan} onClose={() => setScanning(false)} />}
    </main>
  );
}
