"use client";

import { useEffect, useRef, useState } from "react";
import { LogoMark } from "@/components/Logo";
import { Slide } from "@/components/Slide";
import {
  IconArrowUp,
  IconBroadcast,
  IconCheck,
  IconChevronLeft,
  IconChevronRight,
  IconExpand,
  IconMinus,
  IconPencil,
  IconStar,
  IconUsers,
  IconX,
} from "@/components/Icons";
import { api } from "@/lib/client";
import type { LiveState, MonResultat, Niveau } from "./types";
import { ActivityPanel, ResultCard } from "./ActivityPanel";
import { TYPE_LABEL } from "@/lib/letters";
import useSWR from "swr";

const NIVEAUX: {
  v: Niveau;
  label: string;
  icon: React.ReactNode;
  on: string;
  off: string;
}[] = [
  {
    v: "compris",
    label: "Compris",
    icon: <IconCheck size={18} />,
    on: "bg-ok text-white ring-2 ring-ok/40",
    off: "bg-green-50 text-green-700",
  },
  {
    v: "a_revoir",
    label: "À revoir",
    icon: <IconMinus size={18} />,
    on: "bg-warn text-white ring-2 ring-warn/40",
    off: "bg-amber-50 text-amber-700",
  },
  {
    v: "perdu",
    label: "Perdu",
    icon: <IconX size={18} />,
    on: "bg-bad text-white ring-2 ring-bad/40",
    off: "bg-red-50 text-red-700",
  },
];

export function LiveView({
  state,
  token,
  refresh,
  onFeedback,
}: {
  state: LiveState;
  token: string;
  refresh: () => void;
  onFeedback: () => void;
}) {
  const headers = { "x-participant-token": token };
  const call = (path: string, body: unknown, method = "POST") =>
    api(`/api/live/${state.code}${path}`, body, method, headers);

  // null = suivre le direct ; sinon index de la diapo consultée
  const [viewing, setViewing] = useState<number | null>(null);
  // Affichage immédiat de l'avis de compréhension (le serveur confirme ensuite)
  const [niveauLocal, setNiveauLocal] = useState<Record<string, Niveau>>({});
  const [erreurAvis, setErreurAvis] = useState("");

  // « Mes résultats » : rechargés seulement quand une activité se termine ou que ses résultats sont affichés
  const { data: resultats } = useSWR<MonResultat[]>(
    state.resultatsVersion
      ? [`/api/live/${state.code}/resultats`, token, state.resultatsVersion]
      : null,
    ([url, t]: [string, string]) =>
      fetch(url, {
        headers: { "x-participant-token": t },
        cache: "no-store",
      }).then((r) => (r.ok ? r.json() : Promise.reject(r.status))),
    { revalidateOnFocus: false, keepPreviousData: true },
  );
  const vusKey = `formalive:resultats-vus:${state.code}`;
  const [vus, setVus] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(vusKey) ?? "[]");
    } catch {
      return [];
    }
  });
  const dismiss = (id: string) => {
    const next = [...vus, id];
    setVus(next);
    try {
      localStorage.setItem(vusKey, JSON.stringify(next.slice(-50)));
    } catch {
      /* stockage indisponible */
    }
  };
  // Dernière correction pas encore fermée par le participant
  const nouveau = resultats?.find(
    (r) =>
      r.termine &&
      r.lancement_id !== state.activite?.lancement_id &&
      !vus.includes(r.lancement_id),
  );
  const termines = (resultats ?? []).filter((r) => r.termine);
  const idx = viewing === null ? state.index : Math.min(viewing, state.index);
  const diapo = state.diapos[idx];
  const live = idx === state.index;
  const slideRef = useRef<HTMLDivElement>(null);

  if (state.statut === "planifiee") {
    return (
      <Shell state={state}>
        <div className="card p-8 text-center">
          <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-brand-50 text-brand-500">
            <IconBroadcast size={32} />
          </span>
          <h2 className="mt-4 text-xl font-semibold">
            La session va bientôt commencer
          </h2>
          <p className="mt-2 text-muted">
            Bonjour {state.moi.nom} ! Restez sur cette page : la première diapo
            s&apos;affichera dès que {state.formateur} lancera la session.
          </p>
        </div>
      </Shell>
    );
  }

  return (
    <Shell state={state}>
      {state.activite && (
        <ActivityPanel
          key={state.activite.lancement_id}
          activite={state.activite}
          call={call}
          refresh={refresh}
        />
      )}
      {nouveau && (
        <ResultCard
          key={nouveau.lancement_id}
          r={nouveau}
          onClose={() => dismiss(nouveau.lancement_id)}
        />
      )}

      {diapo && (
        <div
          ref={slideRef}
          className="relative overflow-hidden rounded-2xl bg-white shadow-sm [&:fullscreen]:flex [&:fullscreen]:items-center [&:fullscreen]:bg-black"
        >
          <Slide
            slide={diapo}
            className="rounded-2xl"
            sizes="(max-width: 640px) 100vw, 576px"
          />
          <span className="absolute top-3 right-3 rounded-full bg-ink/70 px-3 py-1 text-sm font-semibold text-white">
            {idx + 1} / {state.nbDiapos}
          </span>
        </div>
      )}

      <div className="mt-3 grid grid-cols-3 gap-2">
        <button
          className="btn btn-ghost px-2 text-sm leading-tight"
          disabled={idx === 0}
          onClick={() => setViewing(idx - 1)}
        >
          <IconChevronLeft size={18} /> Diapo précédente
        </button>
        <button
          className="btn btn-ghost px-2 text-sm"
          onClick={() =>
            slideRef.current?.requestFullscreen?.().catch(() => {})
          }
        >
          <IconExpand size={18} /> Plein écran
        </button>
        {live ? (
          <span
            className="btn btn-primary cursor-default px-2 text-sm"
            aria-live="polite"
          >
            <IconBroadcast size={18} /> En direct
          </span>
        ) : (
          <button
            className="btn btn-primary px-2 text-sm leading-tight"
            onClick={() => setViewing(null)}
          >
            <IconBroadcast size={18} /> Retour au direct
          </button>
        )}
      </div>
      {!live && (
        <button
          className="mt-2 w-full text-sm text-brand-600"
          onClick={() => setViewing(idx + 1)}
        >
          Diapo suivante <IconChevronRight size={14} className="inline" />
        </button>
      )}

      {diapo && (
        <Notes
          key={diapo.id}
          diapoId={diapo.id}
          initial={state.moi.notes[diapo.id] ?? ""}
          call={call}
        />
      )}

      {diapo?.mesurer_comprehension && state.statut === "en_cours" && (
        <section className="mt-6">
          <h2 className="font-semibold">Ma compréhension</h2>
          <div className="mt-3 grid grid-cols-3 gap-2">
            {NIVEAUX.map((n) => {
              const active =
                (niveauLocal[diapo.id] ?? state.moi.niveaux[diapo.id]) === n.v;
              return (
                <button
                  key={n.v}
                  aria-pressed={active}
                  className={`flex items-center justify-center gap-2 rounded-xl py-4 font-semibold transition ${active ? n.on : n.off}`}
                  onClick={() => {
                    const avant = niveauLocal[diapo.id];
                    setErreurAvis("");
                    setNiveauLocal((m) => ({ ...m, [diapo.id]: n.v }));
                    call("/meteo", { diapo_id: diapo.id, niveau: n.v })
                      .then(refresh)
                      .catch((e) => {
                        setNiveauLocal((m) => {
                          const next = { ...m };
                          if (avant) next[diapo.id] = avant;
                          else delete next[diapo.id];
                          return next;
                        });
                        setErreurAvis(
                          e instanceof Error
                            ? e.message
                            : "Avis non enregistré, réessayez.",
                        );
                      });
                  }}
                >
                  {n.icon} {n.label}
                </button>
              );
            })}
          </div>
          {erreurAvis && <p className="mt-2 text-sm text-bad">{erreurAvis}</p>}
        </section>
      )}

      {termines.length > 0 && (
        <section className="mt-8">
          <h2 className="font-semibold">Mes résultats</h2>
          <ul className="mt-3 space-y-2">
            {termines.map((r) => (
              <li key={r.lancement_id}>
                <details className="group card overflow-hidden">
                  <summary className="flex cursor-pointer list-none items-center gap-3 p-3">
                    <span
                      className={`flex h-10 w-12 shrink-0 items-center justify-center rounded-lg text-sm font-bold ${
                        !r.score.repondues
                          ? "bg-canvas text-muted"
                          : !r.score.notees
                            ? "bg-brand-50 text-brand-700"
                            : r.score.bonnes === r.score.notees
                              ? "bg-green-100 text-green-800"
                              : r.score.bonnes / r.score.notees >= 0.5
                                ? "bg-amber-100 text-amber-800"
                                : "bg-red-100 text-bad"
                      }`}
                    >
                      {!r.score.repondues
                        ? "—"
                        : r.score.notees
                          ? `${r.score.bonnes}/${r.score.notees}`
                          : "✓"}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">
                        {r.titre}
                      </span>
                      <span className="text-xs text-muted">
                        {TYPE_LABEL[r.type]}
                      </span>
                    </span>
                    <IconChevronRight
                      size={16}
                      className="text-muted transition group-open:rotate-90"
                    />
                  </summary>
                  <div className="border-t border-line p-2">
                    <ResultCard r={r} compact />
                  </div>
                </details>
              </li>
            ))}
          </ul>
        </section>
      )}

      <Questions state={state} call={call} refresh={refresh} />

      <button className="btn btn-ghost mt-8 w-full" onClick={onFeedback}>
        <IconStar size={18} />{" "}
        {state.moi.temoignageEnvoye
          ? "Modifier mon avis"
          : "Donner mon avis sur la session"}
      </button>
    </Shell>
  );
}

function Shell({
  state,
  children,
}: {
  state: LiveState;
  children: React.ReactNode;
}) {
  return (
    <main className="mx-auto w-full max-w-xl flex-1 px-4 pt-4 pb-10">
      <header className="mb-4 flex items-center gap-3">
        <LogoMark size={42} />
        <div className="min-w-0 flex-1">
          <p className="text-lg leading-tight font-bold">
            {state.statut === "en_cours"
              ? "Session en cours"
              : "Session à venir"}
          </p>
          <p className="truncate text-sm text-muted">{state.titre}</p>
        </div>
        <span
          className="flex items-center gap-1.5 text-sm text-muted"
          title="Participants connectés"
        >
          <IconUsers size={20} />
          <span>
            <span className="block leading-none font-semibold text-ink">
              {state.presents}
            </span>
            participants
          </span>
        </span>
      </header>
      {children}
    </main>
  );
}

type Call = (path: string, body: unknown, method?: string) => Promise<unknown>;

function Notes({
  diapoId,
  initial,
  call,
}: {
  diapoId: string;
  initial: string;
  call: Call;
}) {
  const [text, setText] = useState(initial);
  const [saved, setSaved] = useState<"" | "saving" | "saved">("");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const latest = useRef(text);

  useEffect(() => () => clearTimeout(timer.current), []);

  function save(value: string) {
    setSaved("saving");
    call("/notes", { diapo_id: diapoId, texte: value }, "PUT")
      .then(() => setSaved("saved"))
      .catch(() => setSaved(""));
  }

  return (
    <section className="mt-5 rounded-2xl bg-note p-4">
      <label
        htmlFor="notes"
        className="flex items-center justify-between font-medium"
      >
        Mes notes sur cette diapo{" "}
        <IconPencil size={18} className="text-ink/60" />
      </label>
      <textarea
        id="notes"
        className="mt-2 min-h-20 w-full resize-y bg-transparent outline-none placeholder:text-ink/40"
        placeholder="Visibles par vous seul"
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          latest.current = e.target.value;
          clearTimeout(timer.current);
          timer.current = setTimeout(() => save(latest.current), 800);
        }}
        onBlur={() => {
          if (latest.current !== initial) {
            clearTimeout(timer.current);
            save(latest.current);
          }
        }}
      />
      <p className="h-4 text-right text-xs text-ink/50">
        {saved === "saving"
          ? "Enregistrement…"
          : saved === "saved"
            ? "Enregistré"
            : ""}
      </p>
    </section>
  );
}

function Questions({
  state,
  call,
  refresh,
}: {
  state: LiveState;
  call: Call;
  refresh: () => void;
}) {
  const [texte, setTexte] = useState("");
  const [anonyme, setAnonyme] = useState(true);
  const [err, setErr] = useState("");
  // Vote affiché immédiatement ; corrigé si le serveur refuse
  const [voteLocal, setVoteLocal] = useState<Record<string, boolean>>({});
  const open = state.questions.filter((q) => !q.traitee);

  return (
    <section className="mt-8">
      <h2 className="font-semibold">
        Questions de la salle {open.length > 0 && `(${open.length})`}
      </h2>
      {state.statut === "en_cours" && (
        <form
          className="card mt-3 p-3"
          onSubmit={async (e) => {
            e.preventDefault();
            setErr("");
            try {
              await call("/questions", { texte, anonyme });
              setTexte("");
              refresh();
            } catch (e) {
              setErr(e instanceof Error ? e.message : "Erreur");
            }
          }}
        >
          <label htmlFor="q" className="sr-only">
            Votre question
          </label>
          <textarea
            id="q"
            className="w-full resize-none outline-none"
            rows={2}
            maxLength={500}
            placeholder="Posez une question au formateur…"
            value={texte}
            onChange={(e) => setTexte(e.target.value)}
          />
          <div className="mt-2 flex items-center justify-between gap-2">
            <label className="flex items-center gap-2 text-sm text-muted">
              <input
                type="checkbox"
                checked={anonyme}
                onChange={(e) => setAnonyme(e.target.checked)}
              />
              Anonyme
            </label>
            <button
              className="btn btn-primary px-4 py-2 text-sm"
              disabled={!texte.trim()}
            >
              Envoyer
            </button>
          </div>
          {err && <p className="mt-2 text-sm text-bad">{err}</p>}
        </form>
      )}
      <ul className="mt-3 space-y-2">
        {state.questions.map((q0) => {
          const local = voteLocal[q0.id];
          const q =
            local === undefined || local === q0.aVote
              ? q0
              : { ...q0, aVote: local, votes: q0.votes + (local ? 1 : -1) };
          return (
            <li
              key={q.id}
              className={`card flex items-start gap-3 p-3 ${q.traitee ? "opacity-55" : ""}`}
            >
              <button
                className={`flex w-12 shrink-0 flex-col items-center rounded-lg py-1 text-sm font-semibold ${
                  q.aVote
                    ? "bg-brand-500 text-white"
                    : "bg-brand-50 text-brand-600"
                } disabled:opacity-60`}
                disabled={q.miennes}
                aria-pressed={q.aVote}
                title={q.miennes ? "Votre question" : "Moi aussi"}
                onClick={() => {
                  setVoteLocal((m) => ({ ...m, [q.id]: !q.aVote }));
                  call(`/questions/${q.id}/vote`, {})
                    .then(refresh)
                    .catch((e) => {
                      setVoteLocal((m) => ({ ...m, [q.id]: q0.aVote }));
                      setErr(
                        e instanceof Error ? e.message : "Vote non enregistré",
                      );
                    });
                }}
              >
                <IconArrowUp size={16} />
                {q.votes}
              </button>
              <div className="min-w-0">
                <p>{q.texte}</p>
                <p className="mt-0.5 text-xs text-muted">
                  {q.miennes ? "Vous" : (q.auteur ?? "Anonyme")}
                  {q.traitee && " · traitée"}
                </p>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
