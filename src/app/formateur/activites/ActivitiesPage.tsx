"use client";

import { useState } from "react";
import Link from "next/link";
import { IconCheck, IconChevronRight, IconPlay, IconUsers, IconX } from "@/components/Icons";
import { api, formatClock, formatTime } from "@/lib/client";
import { TYPE_LABEL, letterColor } from "@/lib/letters";
import { PageTitle } from "../TrainerShell";
import { type TrainerState, useCurrent } from "../hooks";
import { ActivityForm, type DraftActivity, TypePicker, emptyActivity, withType } from "../ActivityEditor";
import { useCountdown } from "@/app/live/[code]/ActivityPanel";
import { AiQuestions } from "../AiQuestions";

type Lancement = TrainerState["lancements"][number];

export function ActivitiesPage() {
  const { data, mutate, isLoading } = useCurrent();
  const [draft, setDraft] = useState<DraftActivity>(emptyActivity());
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [ouvert, setOuvert] = useState<string | null>(null);
  const [toutBiblio, setToutBiblio] = useState(false);
  const [toutHisto, setToutHisto] = useState(false);

  if (isLoading) return <p className="text-muted">Chargement…</p>;
  const live = data?.session.statut === "en_cours";
  const enCours = data?.lancementEnCours ?? null;
  const passes = data?.lancements.filter((l) => !l.en_cours) ?? [];
  const detail = passes.find((l) => l.id === ouvert) ?? null;
  // Seules les 3 plus récentes sont listées (bouton pour tout afficher)
  const LIMITE = 3;
  const biblio = [...(data?.activites ?? [])].reverse();
  const biblioVisible = toutBiblio ? biblio : biblio.slice(0, LIMITE);
  const passesVisibles = toutHisto ? passes : passes.slice(0, LIMITE);

  async function launch(body: Record<string, unknown>) {
    if (!data) return false;
    if (enCours && !confirm("Une activité est en cours : elle sera terminée et chacun recevra sa correction. Lancer la nouvelle ?")) return false;
    setBusy(true);
    setErr("");
    try {
      await api(`/api/trainer/sessions/${data.session.id}/lancements`, body);
      await mutate();
      window.scrollTo({ top: 0, behavior: "smooth" });
      return true;
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Erreur");
      return false;
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageTitle title="Activités en direct" subtitle="Engager vos participants, en temps réel" />
      {!live && (
        <p className="mb-5 rounded-xl bg-amber-50 p-4 text-amber-800">
          Aucune session en cours.{" "}
          <Link href="/formateur/session" className="font-semibold underline">
            Démarrez une session
          </Link>{" "}
          pour lancer une activité.
        </p>
      )}
      {err && <p className="mb-4 rounded-lg bg-red-50 p-3 text-bad">{err}</p>}

      {data && enCours && <LancementView data={data} l={enCours} refresh={() => mutate()} />}

      <div className="mt-5 grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        {/* Nouvelle activité */}
        <section className="card p-5">
          <h2 className="text-lg font-semibold">Nouvelle activité</h2>
          <p className="mb-4 text-sm text-muted">Lancez-la à tout moment, indépendamment du diaporama.</p>
          <p className="label">1. Type d&apos;activité</p>
          <TypePicker value={draft.type} onChange={(t) => setDraft(withType(draft, t))} />
          <p className="label mt-6">2. Contenu</p>
          <ActivityForm value={draft} onChange={setDraft} />
          <button
            className="btn btn-primary mt-6 w-full py-4 text-lg"
            disabled={!live || busy}
            onClick={async () => {
              if (await launch({ activite: draft })) setDraft(emptyActivity(draft.type));
            }}
          >
            <IconPlay size={20} /> Lancer l&apos;activité
          </button>
          <p className="mt-2 text-center text-sm text-muted">
            Les participants la reçoivent sur leur téléphone. À la fin, chacun reçoit sa correction.
          </p>
        </section>

        <div className="space-y-5">
          {/* Bibliothèque */}
          {data && data.activites.length > 0 && (
            <section className="card p-5">
              <h2 className="text-lg font-semibold">Bibliothèque de la formation</h2>
              <p className="text-xs text-muted">Les {Math.min(LIMITE, biblio.length)} plus récentes sur {biblio.length}</p>
              <ul className="mt-3 space-y-2">
                {biblioVisible.map((a) => (
                  <li key={a.id} className="flex items-center gap-3 rounded-xl border border-line p-3">
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{a.titre}</p>
                      <p className="text-xs text-muted">
                        {TYPE_LABEL[a.type]} · {a.questions.length} question(s)
                        {a.duree_secondes ? ` · ${a.duree_secondes < 60 ? `${a.duree_secondes} s` : `${Math.round(a.duree_secondes / 60)} min`}` : ""}
                        {a.nb_lancements > 0 && ` · lancée ${a.nb_lancements} fois`}
                      </p>
                    </div>
                    <button className="btn btn-ghost px-3 py-1.5 text-sm" disabled={!live || busy} onClick={() => launch({ activite_id: a.id })}>
                      <IconPlay size={14} /> Lancer
                    </button>
                  </li>
                ))}
              </ul>
              <VoirTout total={biblio.length} limite={LIMITE} tout={toutBiblio} onToggle={() => setToutBiblio((v) => !v)} />
            </section>
          )}

          {/* Suggestions de l'IA */}
          {data && (
            <section id="ia" className="card scroll-mt-6 p-5">
              <h2 className="text-lg font-semibold">Suggestions de l&apos;IA</h2>
              <p className="mb-4 text-sm text-muted">
                Questions pour vérifier la compréhension, à partir du contenu des diapos et des avis du groupe. Vous validez avant de lancer.
              </p>
              <AiQuestions
                formationId={data.formation.id}
                sessionId={data.session.id}
                focusOptions={["courante", "difficiles", "formation"]}
                initialFocus={data.meteo.alerte ? "difficiles" : "courante"}
                canLaunch={live}
                onSaved={() => mutate()}
              />
            </section>
          )}

          {/* Historique */}
          {passes.length > 0 && (
            <section className="card p-5">
              <h2 className="text-lg font-semibold">Activités terminées</h2>
              <p className="text-xs text-muted">Les {Math.min(LIMITE, passes.length)} dernières sur {passes.length}</p>
              <ul className="mt-3 divide-y divide-line">
                {passesVisibles.map((l) => {
                  const q = l.resultats.questions.filter((x) => x.reussite !== null);
                  const reussite = q.length ? Math.round(q.reduce((a, x) => a + (x.reussite ?? 0), 0) / q.length) : null;
                  return (
                    <li key={l.id}>
                      <button className="flex w-full items-center gap-3 rounded-lg px-1 py-2.5 text-left hover:bg-canvas" onClick={() => setOuvert(l.id)}>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-medium">{l.activite.titre}</span>
                          <span className="text-xs text-muted">
                            {TYPE_LABEL[l.activite.type]} · {formatTime(l.lance_le)} · {l.resultats.participants} réponse(s)
                            {reussite !== null && ` · ${reussite} % de réussite`}
                          </span>
                        </span>
                        <IconChevronRight size={16} className="text-muted" />
                      </button>
                    </li>
                  );
                })}
              </ul>
              <VoirTout total={passes.length} limite={LIMITE} tout={toutHisto} onToggle={() => setToutHisto((v) => !v)} />
            </section>
          )}
        </div>
      </div>

      {data && detail && (
        <div className="fixed inset-0 z-40 flex items-start justify-center overflow-y-auto bg-ink/50 p-4 sm:p-8" role="dialog" aria-modal="true" onClick={() => setOuvert(null)}>
          <div className="w-full max-w-5xl" onClick={(e) => e.stopPropagation()}>
            <LancementView data={data} l={detail} refresh={() => mutate()} onClose={() => setOuvert(null)} />
          </div>
        </div>
      )}
    </>
  );
}

function VoirTout({ total, limite, tout, onToggle }: { total: number; limite: number; tout: boolean; onToggle: () => void }) {
  if (total <= limite) return null;
  return (
    <button className="mt-3 w-full rounded-lg py-1.5 text-sm font-medium text-brand-600 hover:bg-brand-50" onClick={onToggle}>
      {tout ? "Afficher moins" : `Voir tout (${total})`}
    </button>
  );
}

/** Une activité (en cours ou terminée) : résultats du groupe et résultat de chaque participant */
function LancementView({ data, l, refresh, onClose }: { data: TrainerState; l: Lancement; refresh: () => void; onClose?: () => void }) {
  const { elapsed, remaining } = useCountdown(String(l.lance_le), l.activite.duree_secondes);
  const [busy, setBusy] = useState(false);
  const patch = async (action: string) => {
    setBusy(true);
    try {
      await api(`/api/trainer/lancements/${l.id}`, { action }, "PATCH");
      refresh();
    } finally {
      setBusy(false);
    }
  };
  const presents = Math.max(data.participants.presents, l.resultats.participants);
  const taux = presents ? Math.round((l.resultats.participants / presents) * 100) : 0;
  const pct = l.en_cours && l.activite.duree_secondes && remaining !== null ? (remaining / l.activite.duree_secondes) * 100 : null;
  const graded = l.resultats.questions.some((q) => q.reussite !== null);

  return (
    <section className={`overflow-hidden rounded-2xl bg-white ${l.en_cours ? "shadow-lg ring-2 ring-brand-300" : "shadow-2xl"}`}>
      <div className={`px-5 py-4 text-white ${l.en_cours ? "bg-gradient-to-r from-brand-600 to-brand-400" : "bg-navy-800"}`}>
        <div className="flex flex-wrap items-center gap-3">
          <span className="flex items-center gap-2 text-sm font-semibold">
            <span className={`h-2.5 w-2.5 rounded-full ${l.en_cours ? "animate-pulse bg-white" : "bg-white/50"}`} />
            {l.en_cours ? "Activité en cours" : "Activité terminée"} · {TYPE_LABEL[l.activite.type]}
          </span>
          <span className="ml-auto font-mono text-lg font-semibold">
            {l.en_cours ? formatClock(remaining ?? elapsed) : `lancée à ${formatTime(l.lance_le)}`}
          </span>
          {onClose && (
            <button onClick={onClose} className="rounded-full p-1.5 hover:bg-white/20" aria-label="Fermer">
              <IconX size={18} />
            </button>
          )}
        </div>
        <p className="mt-1 text-xl font-semibold">{l.activite.titre}</p>
        {pct !== null && (
          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/25">
            <div className="h-full rounded-full bg-white transition-[width] duration-500" style={{ width: `${pct}%` }} />
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 gap-6 p-5 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        {/* Résultats du groupe */}
        <div className="space-y-6">
          {l.resultats.questions.map((q, qi) => (
            <div key={q.id}>
              <div className="flex items-start justify-between gap-3">
                <h3 className="text-lg leading-snug font-semibold">
                  {l.resultats.questions.length > 1 && <span className="text-muted">{qi + 1}. </span>}
                  {q.enonce}
                </h3>
                {q.reussite !== null && q.total > 0 && (
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-0.5 text-sm font-semibold ${q.reussite >= 70 ? "bg-green-100 text-green-800" : q.reussite >= 40 ? "bg-amber-100 text-amber-800" : "bg-red-100 text-bad"}`}
                  >
                    {q.reussite} % de réussite
                  </span>
                )}
              </div>
              <p className="text-sm text-muted">{q.total} réponse(s)</p>
              {q.choix.length > 0 && (
                <ul className="mt-3 space-y-3">
                  {q.choix.map((c, i) => (
                    <li key={c.id} className="flex items-center gap-3">
                      <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full font-semibold text-white ${letterColor(i)}`}>{c.lettre}</span>
                      <div className="min-w-0 flex-1">
                        <p className="flex items-center gap-1.5 truncate">
                          {c.libelle}
                          {c.est_correct && (
                            <span className="inline-flex items-center gap-0.5 text-xs font-semibold text-ok">
                              <IconCheck size={12} /> bonne réponse
                            </span>
                          )}
                        </p>
                        <div className="mt-1 h-3 rounded-full bg-line">
                          <div className={`h-3 rounded-full ${c.est_correct ? "bg-ok" : letterColor(i)} transition-[width] duration-700`} style={{ width: `${c.pct}%` }} />
                        </div>
                      </div>
                      <span className="w-20 text-right text-sm">
                        <span className="text-lg font-semibold">{c.pct} %</span> <span className="text-muted">({c.count})</span>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              {q.moyenne !== null && (
                <div className="mt-3">
                  <div className="grid grid-cols-5 gap-1 text-center text-sm">
                    {q.echelle.map((e) => (
                      <div key={e.valeur} className="rounded-lg bg-brand-50 p-2">
                        <p className="font-semibold">{e.valeur}</p>
                        <p className="text-muted">{e.count}</p>
                      </div>
                    ))}
                  </div>
                  <p className="mt-2 font-medium">Moyenne du groupe : {q.moyenne.toFixed(1)} / 5</p>
                </div>
              )}
              {q.textes.length > 0 && (
                <ul className="mt-3 flex max-h-64 flex-wrap gap-2 overflow-y-auto">
                  {q.textes.map((t, i) => (
                    <li key={i} className="rounded-full bg-brand-50 px-3 py-1 text-sm text-brand-700">
                      {t}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </div>

        {/* Participation et résultats individuels */}
        <div className="space-y-4">
          <div className="rounded-2xl bg-brand-50 p-4">
            <div className="flex items-center gap-3">
              <span className="flex h-11 w-11 items-center justify-center rounded-full bg-brand-100 text-brand-600">
                <IconUsers />
              </span>
              <p>
                <span className="block text-2xl font-bold">
                  {l.resultats.participants} / {presents}
                </span>
                <span className="text-sm text-muted">participants ont répondu</span>
              </p>
            </div>
            <div className="mt-3 h-2 rounded-full bg-white">
              <div className="h-2 rounded-full bg-brand-500 transition-[width] duration-700" style={{ width: `${taux}%` }} />
            </div>
          </div>

          {l.scores ? (
            <div>
              <p className="mb-2 text-sm font-semibold">Résultat de chaque participant</p>
              <ul className="max-h-80 divide-y divide-line overflow-y-auto rounded-xl border border-line">
                {l.scores.map((s) => (
                  <li key={s.participant_id} className="flex items-center justify-between gap-2 px-3 py-2 text-sm">
                    <span className="truncate">{s.nom}</span>
                    {!s.repondues ? (
                      <span className="text-xs text-muted">{l.en_cours ? "en attente…" : "pas de réponse"}</span>
                    ) : graded ? (
                      <span
                        className={`rounded-full px-2 py-0.5 text-xs font-semibold ${s.bonnes === s.notees ? "bg-green-100 text-green-800" : s.bonnes / Math.max(1, s.notees) >= 0.5 ? "bg-amber-100 text-amber-800" : "bg-red-100 text-bad"}`}
                      >
                        {s.bonnes} / {s.notees}
                      </span>
                    ) : (
                      <span className="text-xs font-medium text-ok">✓ a répondu</span>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="rounded-xl bg-canvas p-3 text-sm text-muted">
              Résultats anonymes : vous voyez les totaux du groupe ; chaque participant voit sa propre correction sur son téléphone.
            </p>
          )}

          {l.en_cours ? (
            <div className="space-y-2">
              <button className="btn btn-primary w-full" disabled={busy} onClick={() => patch("terminer")}>
                <IconCheck size={18} /> Terminer et envoyer les corrections
              </button>
              <button className="btn btn-ghost w-full text-sm" disabled={busy} onClick={() => patch(l.resultats_affiches ? "masquer_resultats" : "afficher_resultats")}>
                {l.resultats_affiches ? "Masquer les résultats du groupe" : "Montrer les résultats du groupe en direct"}
              </button>
              {!!l.activite.duree_secondes && (
                <p className="text-center text-xs text-muted">L&apos;activité se termine automatiquement à la fin du temps.</p>
              )}
            </div>
          ) : (
            <p className="flex items-center gap-2 rounded-xl bg-green-50 p-3 text-sm text-green-800">
              <IconCheck size={18} /> Terminée : chaque participant a reçu sa correction.
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
