"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Slide } from "@/components/Slide";
import { Avatar } from "@/components/Avatar";
import {
  IconAlert,
  IconCheck,
  IconChevronLeft,
  IconChevronRight,
  IconExpand,
  IconInfo,
  IconPlay,
} from "@/components/Icons";
import { api, formatTime } from "@/lib/client";
import { PageTitle } from "../TrainerShell";
import { type TrainerState, useCurrent } from "../hooks";
import { MeteoDonut, SessionCode, SessionTimer } from "../widgets";

export function SessionDashboard() {
  const { data, mutate, isLoading } = useCurrent();
  const [err, setErr] = useState("");

  const act = useCallback(
    async (body: Record<string, unknown>) => {
      if (!data) return;
      setErr("");
      const url = `/api/trainer/sessions/${data.session.id}`;
      // Changement de diapo optimiste : l'écran suit immédiatement, le serveur confirme ensuite
      const nav = body.action === "suivante" || body.action === "precedente" || body.action === "aller";
      try {
        await mutate(api(url, body), {
          revalidate: false,
          rollbackOnError: true,
          populateCache: true,
          ...(nav && {
            optimisticData: (cur?: TrainerState | null) => {
              if (!cur) return cur ?? null;
              const max = cur.diapos.length - 1;
              const i =
                body.action === "suivante"
                  ? cur.session.index + 1
                  : body.action === "precedente"
                    ? cur.session.index - 1
                    : Number(body.index);
              return { ...cur, session: { ...cur.session, index: Math.max(0, Math.min(max, i)) } };
            },
          }),
        });
      } catch (e) {
        setErr(e instanceof Error ? e.message : "Erreur");
      }
    },
    [data, mutate],
  );

  // Flèches du clavier (ou télécommande de présentation) pour changer de diapo
  useEffect(() => {
    if (data?.session.statut !== "en_cours") return;
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (el.closest("input, textarea, select, [contenteditable]")) return;
      if (["ArrowRight", "PageDown", " "].includes(e.key)) {
        e.preventDefault();
        act({ action: "suivante" });
      } else if (["ArrowLeft", "PageUp"].includes(e.key)) {
        e.preventDefault();
        act({ action: "precedente" });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [data?.session.statut, act]);

  if (isLoading) return <DashboardSkeleton />;

  if (!data) {
    return (
      <>
        <PageTitle title="Session en cours" />
        <div className="card mx-auto max-w-lg p-8 text-center">
          <h2 className="text-xl font-semibold">Aucune session pour le moment</h2>
          <p className="mt-2 text-muted">Choisissez une formation pour planifier ou lancer une session.</p>
          <Link href="/formateur/formations" className="btn btn-primary mt-6">
            Mes formations
          </Link>
        </div>
      </>
    );
  }

  const { session, diapos } = data;
  const subtitle = [data.formation.titre, session.titre_groupe].filter(Boolean).join(" · ");

  if (session.statut === "planifiee") {
    return (
      <>
        <PageTitle title="Session planifiée" subtitle={subtitle} />
        <div className="card mx-auto max-w-2xl p-8">
          <SessionCode code={session.code} size={160} />
          <p className="mt-6 text-muted">
            Les participants peuvent déjà rejoindre la session avec ce code ou ce QR code. Ils verront la première diapo
            dès que vous démarrerez.
          </p>
          <p className="mt-2 text-sm text-muted">
            {data.participants.total} participant(s) inscrit(s)
            {session.lieu && ` · ${session.lieu}`}
            {session.date_prevue && ` · prévue le ${new Date(session.date_prevue).toLocaleString("fr-FR")}`}
          </p>
          {err && <p className="mt-4 text-bad">{err}</p>}
          <div className="mt-6 flex flex-wrap gap-3">
            <button className="btn btn-primary" onClick={() => act({ action: "demarrer" })}>
              <IconPlay size={18} /> Démarrer la session
            </button>
            <a className="btn btn-ghost" href={`/projection/${session.code}`} target="_blank" rel="noreferrer">
              <IconExpand size={18} /> Écran de projection
            </a>
            <button
              className="btn btn-danger"
              onClick={() => confirm("Annuler cette session ?") && act({ action: "annuler" })}
            >
              Annuler la session
            </button>
          </div>
        </div>
      </>
    );
  }

  if (session.statut !== "en_cours") {
    return (
      <>
        <PageTitle title="Dernière session" subtitle={subtitle} />
        <div className="card mx-auto max-w-2xl p-8">
          <p className="text-lg font-semibold">
            Session {session.code} {session.statut === "terminee" ? "terminée" : "annulée"}
          </p>
          <p className="mt-2 text-muted">
            {data.participants.total} participants
            {data.temoignages.moyenne !== null && ` · note moyenne ${data.temoignages.moyenne.toFixed(1)} / 5`}
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link href="/formateur/rapport" className="btn btn-primary">
              Voir le rapport
            </Link>
            <Link href="/formateur/temoignages" className="btn btn-ghost">
              Témoignages ({data.temoignages.liste.length})
            </Link>
            <Link href="/formateur/formations" className="btn btn-ghost">
              Nouvelle session
            </Link>
          </div>
        </div>
      </>
    );
  }

  const idx = session.index;
  const current = diapos[idx];
  const next = diapos[idx + 1];

  return (
    <>
      <PageTitle
        title="Session en cours"
        subtitle={subtitle}
        actions={
          <>
            <span className="flex items-center gap-2 rounded-xl bg-white px-3 py-2 ring-1 ring-line">
              <span className="text-sm text-muted">Code</span>
              <span className="font-mono text-lg font-bold tracking-widest text-brand-700">{session.code}</span>
            </span>
            <button
              className="btn btn-danger"
              onClick={() => confirm("Terminer la session ? Les participants pourront donner leur avis.") && act({ action: "terminer" })}
            >
              Terminer
            </button>
          </>
        }
      />
      {err && <p className="mb-4 rounded-lg bg-red-50 p-3 text-bad">{err}</p>}

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)_minmax(0,1fr)]">
        {/* Diapo actuelle */}
        <section className="card flex flex-col p-5">
          <h2 className="text-lg font-semibold">Diapositive actuelle</h2>
          <div className="mt-4">{current && <Slide slide={current} className="ring-1 ring-line" sizes="(max-width: 1280px) 100vw, 45vw" />}</div>
          <p className="mt-3 text-sm">
            Diapositive {idx + 1} sur {diapos.length}
          </p>
          <SlideStrip data={data} onGo={(i) => act({ action: "aller", index: i })} />
        </section>

        {/* Prochaine diapo + notes */}
        <div className="flex flex-col gap-5">
          <section className="card p-5">
            <h2 className="text-lg font-semibold">Prochaine diapositive</h2>
            <div className="mt-4">
              {next ? (
                <Slide slide={next} className="ring-1 ring-line" sizes="(max-width: 1280px) 100vw, 25vw" />
              ) : (
                <p className="rounded-xl bg-canvas p-6 text-center text-muted">Dernière diapo</p>
              )}
            </div>
          </section>
          <section className="card flex-1 p-5">
            <h2 className="text-lg font-semibold">Mes notes</h2>
            <Notes diapo={current} />
          </section>
        </div>

        {/* Minuteur, compréhension, questions */}
        <div className="flex flex-col gap-5">
          <section className="card p-5">
            <h2 className="mb-2 text-lg font-semibold">Minuteur</h2>
            <SessionTimer sessionId={session.id} defaultMinutes={data.formation.duree_minutes ?? 30} />
          </section>
          <Meteo data={data} />
          <Questions data={data} refresh={() => mutate()} />
        </div>
      </div>

      <div className="sticky bottom-3 z-10 mt-5 grid grid-cols-[auto_auto_1fr] gap-2 rounded-2xl bg-canvas/80 p-1 backdrop-blur sm:grid-cols-3 sm:gap-3">
        <button
          className="btn btn-ghost px-4 py-3.5 text-base sm:py-4"
          disabled={idx === 0}
          onClick={() => act({ action: "precedente" })}
          aria-label="Diapositive précédente"
        >
          <IconChevronLeft /> <span className="hidden sm:inline">Diapositive précédente</span>
        </button>
        <a
          aria-label="Plein écran (projection)"
          className="btn px-4 py-3.5 text-base hover:bg-white sm:py-4"
          href={`/projection/${session.code}`}
          target="formalive-projection"
          title="Ouvre l'écran de projection (à afficher sur le vidéoprojecteur)"
        >
          <IconExpand /> <span className="hidden sm:inline">Plein écran</span>
        </a>
        <button
          className="btn btn-primary py-3.5 text-base sm:py-4"
          disabled={idx >= diapos.length - 1}
          onClick={() => act({ action: "suivante" })}
        >
          <span className="sm:hidden">Suivante</span>
          <span className="hidden sm:inline">Diapositive suivante</span> <IconChevronRight />
        </button>
      </div>
    </>
  );
}

function SlideStrip({ data, onGo }: { data: TrainerState; onGo: (i: number) => void }) {
  return (
    <div className="mt-4 flex gap-2 overflow-x-auto pb-2" aria-label="Aller à la diapo">
      {data.diapos.map((d, i) => {
        const m = data.meteoParDiapo[i];
        return (
          <button
            key={d.id}
            onClick={() => onGo(i)}
            title={d.titre ?? `Diapo ${i + 1}`}
            className={`relative w-24 shrink-0 rounded-lg transition ${
              i === data.session.index ? "ring-2 ring-brand-500" : "opacity-70 hover:opacity-100"
            }`}
          >
            <Slide slide={d} className="rounded-lg ring-1 ring-line" sizes="96px" />
            <span className="absolute bottom-1 left-1 rounded bg-ink/70 px-1.5 text-[10px] text-white">{i + 1}</span>
            {m.alerte && <span className="absolute top-1 right-1 h-2.5 w-2.5 rounded-full bg-bad" title="Alerte compréhension" />}
          </button>
        );
      })}
    </div>
  );
}

function Notes({ diapo }: { diapo?: TrainerState["diapos"][number] }) {
  const lines = (diapo?.notes_formateur ?? "").split(/\r?\n/).map((l) => l.replace(/^[-•*]\s*/, "").trim()).filter(Boolean);
  return (
    <div className="mt-4 min-h-40 rounded-xl bg-note p-4">
      {lines.length ? (
        <ul className="list-disc space-y-2 pl-5">
          {lines.map((l, i) => (
            <li key={i}>{l}</li>
          ))}
        </ul>
      ) : (
        <p className="text-ink/50">Aucune note pour cette diapo.</p>
      )}
      {diapo?.notes_presentateur && (
        <p className="mt-4 border-t border-ink/10 pt-3 text-sm whitespace-pre-line text-ink/70">
          <span className="font-semibold">Notes du PowerPoint : </span>
          {diapo.notes_presentateur}
        </p>
      )}
    </div>
  );
}

function Meteo({ data }: { data: TrainerState }) {
  const m = data.meteo;
  const current = data.diapos[data.session.index];
  return (
    <section className="card p-5">
      <h2 className="flex items-center justify-between text-lg font-semibold">
        Compréhension du groupe
        <span
          className="text-muted"
          title={`Avis des participants sur la diapo affichée. Alerte au-delà de ${m.seuil} % de « perdu ».`}
        >
          <IconInfo />
        </span>
      </h2>
      {!current?.mesurer_comprehension ? (
        <p className="mt-4 text-muted">Compréhension non mesurée sur cette diapo.</p>
      ) : (
        <>
          <div className="mt-4 flex items-center gap-5">
            <MeteoDonut compris={m.compris} aRevoir={m.aRevoir} perdu={m.perdu} />
            <ul className="flex-1 space-y-3 text-sm">
              {[
                ["Comprend", m.compris, "bg-ok"],
                ["Hésite", m.aRevoir, "bg-warn"],
                ["Est perdu", m.perdu, "bg-bad"],
              ].map(([l, v, c]) => (
                <li key={l as string} className="flex items-center gap-2">
                  <span className={`h-3 w-3 rounded-full ${c}`} />
                  <span className="flex-1">{l}</span>
                  <span className="font-medium">{v} %</span>
                </li>
              ))}
            </ul>
          </div>
          <p className="mt-3 text-xs text-muted">
            {m.total} avis sur {data.participants.presents} participant(s) connecté(s)
          </p>
          {m.alerte && (
            <p className="mt-3 flex items-center gap-2 rounded-xl bg-red-50 p-3 font-medium text-bad" role="alert">
              <IconAlert /> Plus de {m.seuil} % des participants sont perdus
            </p>
          )}
          {m.alerte && (
            <Link href="/formateur/activites#ia" className="mt-2 inline-block text-sm font-medium text-brand-600">
              Vérifier avec des questions proposées par l&apos;IA →
            </Link>
          )}
        </>
      )}
    </section>
  );
}

function Questions({ data, refresh }: { data: TrainerState; refresh: () => void }) {
  const open = data.questions.filter((q) => !q.traitee);
  const done = data.questions.filter((q) => q.traitee);
  return (
    <section className="card p-5">
      <h2 className="text-lg font-semibold">Questions ({open.length})</h2>
      {open.length === 0 && <p className="mt-3 text-sm text-muted">Aucune question en attente.</p>}
      <ul className="mt-3 max-h-96 space-y-4 overflow-y-auto">
        {[...open, ...done].map((q) => (
          <li key={q.id} className={`flex gap-3 ${q.traitee ? "opacity-50" : ""}`}>
            <Avatar name={q.auteur ?? "?"} size={38} />
            <div className="min-w-0 flex-1">
              <p className="flex justify-between gap-2 text-sm">
                <span className="font-semibold">{q.auteur ?? "Anonyme"}</span>
                <span className="text-muted">{formatTime(q.posee_le)}</span>
              </p>
              <p className="text-sm">{q.texte}</p>
              <div className="mt-1 flex items-center gap-3 text-xs text-muted">
                {q.votes > 0 && <span>▲ {q.votes}</span>}
                <button
                  className="flex items-center gap-1 hover:text-ink"
                  onClick={async () => {
                    await api(`/api/trainer/questions/${q.id}`, { traitee: !q.traitee }, "PATCH");
                    refresh();
                  }}
                >
                  <IconCheck size={14} /> {q.traitee ? "Rouvrir" : "Traitée"}
                </button>
              </div>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Squelette affiché pendant le premier chargement (même disposition que le tableau de bord) */
function DashboardSkeleton() {
  const block = "animate-pulse rounded-2xl bg-line/70";
  return (
    <div aria-busy="true" aria-label="Chargement de la session">
      <div className={`${block} mb-2 h-9 w-72`} />
      <div className={`${block} mb-6 h-6 w-96 max-w-full`} />
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)_minmax(0,1fr)]">
        <div className={`${block} h-[460px]`} />
        <div className="flex flex-col gap-5">
          <div className={`${block} h-56`} />
          <div className={`${block} h-56`} />
        </div>
        <div className="flex flex-col gap-5">
          <div className={`${block} h-40`} />
          <div className={`${block} h-64`} />
        </div>
      </div>
    </div>
  );
}
