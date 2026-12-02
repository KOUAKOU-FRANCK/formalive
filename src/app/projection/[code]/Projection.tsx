"use client";

import { useEffect, useRef } from "react";
import { useParams } from "next/navigation";
import useSWR from "swr";
import { QRCodeSVG } from "qrcode.react";
import { Logo } from "@/components/Logo";
import { Slide } from "@/components/Slide";
import { IconExpand, IconUsers } from "@/components/Icons";
import { fetcher } from "@/lib/client";
import { pollInterval, useSessionSignal } from "@/lib/useSessionSignal";
import type { PublicState } from "@/app/live/[code]/types";

/**
 * Écran à afficher sur le vidéoprojecteur : diapo en cours (pilotée par le formateur),
 * code et QR code pour rejoindre, et résultats d'activité quand le formateur les partage.
 */
export function Projection() {
  const { code } = useParams<{ code: string }>();
  const ref = useRef<HTMLDivElement>(null);
  const live = useRef(false);
  const { data, error, mutate } = useSWR<PublicState>(`/api/live/${code}`, fetcher, {
    refreshInterval: () => pollInterval(live.current, 1000),
  });
  // La projection affiche aussi les résultats en direct : elle écoute toutes les portées
  const connected = useSessionSignal(data ? code : null, () => mutate(), ["tous", "formateur"]);
  useEffect(() => {
    live.current = connected;
  }, [connected]);

  if (error) return <p className="m-auto text-xl text-muted">Session introuvable.</p>;
  if (!data) return <p className="m-auto text-muted">Chargement…</p>;

  const url = `${typeof window !== "undefined" ? window.location.origin : ""}/rejoindre?code=${data.code}`;
  const joinPanel = (
    <div className="flex max-w-full flex-col items-center gap-4 rounded-2xl bg-white p-5 shadow-xl sm:flex-row sm:gap-5">
      <QRCodeSVG value={url} size={150} marginSize={0} className="shrink-0" />
      <div className="min-w-0 text-center sm:text-left">
        <p className="text-lg text-muted">Code de session</p>
        <p className="font-mono text-4xl font-bold tracking-widest text-brand-600 sm:text-6xl">{data.code}</p>
        <p className="mt-1 text-muted">{url.replace(/^https?:\/\//, "").replace(/\?code=.*/, "")}</p>
      </div>
    </div>
  );

  const a = data.activite;
  return (
    <div ref={ref} className="flex min-h-dvh flex-1 flex-col bg-navy-900 p-6 text-white">
      <header className="mb-4 flex items-center gap-4">
        <Logo size={34} light />
        <p className="min-w-0 flex-1 truncate text-lg text-white/70">{data.titre}</p>
        <span className="flex items-center gap-2 text-white/70">
          <IconUsers /> {data.presents}
        </span>
        <button
          className="rounded-lg p-2 text-white/60 hover:bg-white/10"
          aria-label="Plein écran"
          onClick={() => (document.fullscreenElement ? document.exitFullscreen() : ref.current?.requestFullscreen())}
        >
          <IconExpand />
        </button>
      </header>

      {data.statut === "planifiee" ? (
        <div className="m-auto text-center">
          <p className="mb-8 text-4xl font-semibold">Rejoignez la session</p>
          {joinPanel}
        </div>
      ) : data.statut !== "en_cours" ? (
        <p className="m-auto text-4xl font-semibold">Merci pour votre participation !</p>
      ) : a?.resultats ? (
        <div className="m-auto w-full max-w-4xl">
          {a.resultats.questions.map((q) => (
            <div key={q.id} className="mb-8">
              <h1 className="text-4xl leading-tight font-semibold">{q.enonce}</h1>
              <p className="mt-2 text-xl text-white/60">{q.total} réponses</p>
              <ul className="mt-6 space-y-5">
                {q.choix.map((c) => (
                  <li key={c.id}>
                    <div className="flex justify-between text-2xl">
                      <span>
                        {c.lettre}. {c.libelle} {c.est_correct && "✓"}
                      </span>
                      <span className="font-semibold">{c.pct} %</span>
                    </div>
                    <div className="mt-2 h-5 rounded-full bg-white/10">
                      <div className={`h-5 rounded-full ${c.est_correct ? "bg-ok" : "bg-brand-400"}`} style={{ width: `${c.pct}%` }} />
                    </div>
                  </li>
                ))}
              </ul>
              {q.textes.length > 0 && (
                <ul className="mt-6 flex flex-wrap gap-3">
                  {q.textes.slice(0, 40).map((t, i) => (
                    <li key={i} className="rounded-full bg-white/10 px-4 py-2 text-xl">
                      {t}
                    </li>
                  ))}
                </ul>
              )}
              {q.moyenne !== null && <p className="mt-4 text-3xl">Moyenne : {q.moyenne.toFixed(1)} / 5</p>}
            </div>
          ))}
        </div>
      ) : a ? (
        <div className="m-auto w-full max-w-4xl text-center">
          <p className="text-xl text-brand-300">Répondez sur votre téléphone</p>
          {a.questions.slice(0, 1).map((q) => (
            <div key={q.id}>
              <h1 className="mt-4 text-5xl leading-tight font-semibold">{q.enonce}</h1>
              <ul className="mt-10 grid gap-4 text-left text-2xl sm:grid-cols-2">
                {q.choix.map((c) => (
                  <li key={c.id} className="rounded-2xl bg-white/10 p-5">
                    <span className="mr-3 font-bold text-brand-300">{c.lettre}</span>
                    {c.libelle}
                  </li>
                ))}
              </ul>
            </div>
          ))}
          {a.questions.length > 1 && <p className="mt-6 text-xl text-white/60">{a.questions.length} questions</p>}
          <div className="mt-10 flex justify-center">{joinPanel}</div>
        </div>
      ) : (
        <div className="relative m-auto w-full max-w-[min(100%,calc((100dvh-7rem)*1.6))]">
          {data.diapo && <Slide slide={data.diapo} className="shadow-2xl" sizes="100vw" />}
          <div className="absolute right-4 bottom-4 flex items-center gap-3 rounded-xl bg-white/95 px-4 py-2 text-ink shadow-lg">
            <QRCodeSVG value={url} size={56} marginSize={0} />
            <span className="font-mono text-2xl font-bold tracking-widest text-brand-600">{data.code}</span>
          </div>
        </div>
      )}
    </div>
  );
}
