"use client";

import { useEffect, useState } from "react";
import { IconCheck, IconX } from "@/components/Icons";
import { formatClock } from "@/lib/client";
import { TYPE_LABEL, letterColor, letterMuted, letterRing, letterSoft } from "@/lib/letters";
import type { ActiviteLive, MonResultat } from "./types";

export function useCountdown(lanceLe: string, duree: number | null) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, []);
  const elapsed = Math.max(0, Math.floor((now - new Date(lanceLe).getTime()) / 1000));
  return { elapsed, remaining: duree ? Math.max(0, duree - elapsed) : null };
}

type Answer = { question_id: string; choix_id?: string; texte_libre?: string; valeur_echelle?: number };

/** Activité en cours, côté participant : répondre, puis attendre la correction */
export function ActivityPanel({
  activite,
  call,
  refresh,
}: {
  activite: ActiviteLive;
  call: (path: string, body: unknown) => Promise<unknown>;
  refresh: () => void;
}) {
  const answeredIds = new Set(activite.mesReponses.map((r) => r.question_id));
  const pending = activite.questions.filter((q) => !answeredIds.has(q.id));
  const [draft, setDraft] = useState<Record<string, Answer>>({});
  const [step, setStep] = useState(0);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const { remaining } = useCountdown(activite.lance_le, activite.duree_secondes);
  const timeUp = remaining === 0;
  const isQuiz = activite.type === "quiz";
  const q = pending[Math.min(step, pending.length - 1)];
  const answer = q ? draft[q.id] : undefined;
  const canSend =
    !!answer && (activite.type !== "ouverte" || !!answer.texte_libre?.trim());

  async function submit(answers: Answer[]) {
    setBusy(true);
    setErr("");
    try {
      await call("/reponses", { lancement_id: activite.lancement_id, reponses: answers });
      setDraft({});
      setStep(0);
      refresh();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Erreur");
    } finally {
      setBusy(false);
    }
  }
  const set = (a: Answer) => setDraft((d) => ({ ...d, [a.question_id]: a }));
  const pct = activite.duree_secondes && remaining !== null ? (remaining / activite.duree_secondes) * 100 : null;

  return (
    <section className="mb-5 overflow-hidden rounded-2xl bg-white shadow-lg ring-2 ring-brand-300" aria-live="polite">
      {/* En-tête : type d'activité et temps restant */}
      <div className="bg-gradient-to-r from-brand-600 to-brand-400 px-4 py-3 text-white">
        <div className="flex items-center justify-between text-sm">
          <span className="flex items-center gap-2 font-semibold">
            <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-white" /> {TYPE_LABEL[activite.type]}
            {isQuiz && activite.questions.length > 1 && (
              <span className="font-normal text-white/80">· {activite.questions.length} questions</span>
            )}
          </span>
          {remaining !== null && (
            <span className={`rounded-full px-2.5 py-0.5 font-mono font-semibold ${remaining <= 10 ? "bg-bad" : "bg-white/20"}`}>
              {formatClock(remaining)}
            </span>
          )}
        </div>
        {pct !== null && (
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/25">
            <div className="h-full rounded-full bg-white transition-[width] duration-500" style={{ width: `${pct}%` }} />
          </div>
        )}
      </div>

      <div className="p-4">
        {pending.length > 0 && !timeUp ? (
          <>
            {isQuiz && pending.length > 1 && (
              <div className="mb-2 flex gap-1" aria-label={`Question ${step + 1} sur ${pending.length}`}>
                {pending.map((p, i) => (
                  <span key={p.id} className={`h-1.5 flex-1 rounded-full ${i < step ? "bg-brand-500" : i === step ? "bg-brand-300" : "bg-line"}`} />
                ))}
              </div>
            )}
            <h2 className="text-xl leading-snug font-semibold">{q.enonce}</h2>

            {activite.type === "ouverte" ? (
              <>
                <textarea
                  className="input mt-4 text-base"
                  rows={3}
                  maxLength={300}
                  placeholder="Votre réponse"
                  value={answer?.texte_libre ?? ""}
                  onChange={(e) => set({ question_id: q.id, texte_libre: e.target.value })}
                />
                <p className="mt-1 text-right text-xs text-muted">{(answer?.texte_libre ?? "").length} / 300</p>
              </>
            ) : activite.type === "auto_evaluation" ? (
              <div className="mt-4">
                <div className="grid grid-cols-5 gap-2">
                  {[1, 2, 3, 4, 5].map((v) => {
                    const on = answer?.valeur_echelle === v;
                    return (
                      <button
                        key={v}
                        aria-pressed={on}
                        onClick={() => set({ question_id: q.id, valeur_echelle: v })}
                        className={`rounded-xl py-4 text-xl font-bold transition ${on ? "scale-105 bg-brand-500 text-white shadow" : "bg-brand-50 text-brand-700"}`}
                      >
                        {v}
                      </button>
                    );
                  })}
                </div>
                <div className="mt-1 flex justify-between text-xs text-muted">
                  <span>Pas du tout</span>
                  <span>Tout à fait</span>
                </div>
              </div>
            ) : (
              <div className={`mt-4 grid gap-2 ${activite.type === "vrai_faux" ? "grid-cols-2" : ""}`}>
                {q.choix.map((c, i) => {
                  const on = answer?.choix_id === c.id;
                  return (
                    <button
                      key={c.id}
                      aria-pressed={on}
                      onClick={() => set({ question_id: q.id, choix_id: c.id })}
                      className={`flex items-center gap-3 rounded-xl p-3 text-left text-base transition ${
                        on ? `${letterSoft(i)} ring-2 ${letterRing(i)} font-semibold` : "bg-canvas hover:bg-brand-50"
                      } ${activite.type === "vrai_faux" ? "justify-center py-5 text-lg" : ""}`}
                    >
                      {activite.type !== "vrai_faux" && (
                        <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg font-bold text-white ${letterColor(i)}`}>
                          {c.lettre}
                        </span>
                      )}
                      {c.libelle}
                      {on && <IconCheck size={18} className="ml-auto shrink-0" />}
                    </button>
                  );
                })}
              </div>
            )}

            {err && <p className="mt-3 rounded-lg bg-red-50 p-2 text-sm text-bad">{err}</p>}

            {isQuiz && step < pending.length - 1 ? (
              <button className="btn btn-primary mt-4 w-full py-3.5 text-base" disabled={!canSend} onClick={() => setStep((s) => s + 1)}>
                Question suivante
              </button>
            ) : (
              <button
                className="btn btn-primary mt-4 w-full py-3.5 text-base"
                disabled={busy || !canSend || (isQuiz && !pending.every((p) => draft[p.id]))}
                onClick={() => submit(isQuiz ? pending.map((p) => draft[p.id]) : [draft[q.id]])}
              >
                {busy ? "Envoi…" : "Envoyer ma réponse"}
              </button>
            )}
            {isQuiz && step > 0 && (
              <button className="mt-2 w-full text-sm text-muted" onClick={() => setStep((s) => s - 1)}>
                ← Question précédente
              </button>
            )}
          </>
        ) : (
          <Waiting activite={activite} timeUp={timeUp && pending.length > 0} />
        )}
      </div>
    </section>
  );
}

/** Réponse envoyée : rappel de la réponse, résultats du groupe si le formateur les affiche */
function Waiting({ activite, timeUp }: { activite: ActiviteLive; timeUp: boolean }) {
  const mine = activite.mesReponses;
  return (
    <div className="text-center">
      {timeUp ? (
        <p className="text-lg font-semibold">Temps écoulé</p>
      ) : (
        <>
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-green-100 text-ok">
            <IconCheck size={30} />
          </span>
          <p className="mt-3 text-lg font-semibold">Réponse envoyée</p>
        </>
      )}
      {mine.length > 0 && (
        <ul className="mt-3 space-y-1 text-sm text-muted">
          {activite.questions.map((q) => {
            const r = mine.find((m) => m.question_id === q.id);
            if (!r) return null;
            const c = q.choix.find((x) => x.id === r.choix_id);
            const txt = c ? `${c.lettre}. ${c.libelle}` : r.texte_libre ?? (r.valeur_echelle ? `${r.valeur_echelle} / 5` : "");
            return (
              <li key={q.id}>
                {activite.questions.length > 1 && <span className="text-ink">{q.enonce.slice(0, 50)}… </span>}
                Votre réponse : <span className="font-medium text-ink">{txt}</span>
              </li>
            );
          })}
        </ul>
      )}
      <p className="mt-4 flex items-center justify-center gap-2 text-sm text-brand-700">
        <span className="h-2 w-2 animate-ping rounded-full bg-brand-500" />
        Votre résultat s&apos;affichera à la fin de l&apos;activité
      </p>
      {activite.resultats && (
        <div className="mt-4 border-t border-line pt-4 text-left">
          <p className="mb-2 text-sm font-semibold">Réponses du groupe en direct</p>
          {activite.resultats.questions.map((rq) => (
            <div key={rq.id} className="mb-3">
              {activite.resultats!.questions.length > 1 && <p className="text-sm">{rq.enonce}</p>}
              {rq.choix.map((c, i) => (
                <Bar key={c.id} label={`${c.lettre}. ${c.libelle}`} pct={c.pct} color={letterColor(i)} />
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function Bar({ label, pct, color, extra }: { label: string; pct: number; color: string; extra?: React.ReactNode }) {
  return (
    <div className="mt-2">
      <div className="flex items-center justify-between gap-2 text-sm">
        <span className="flex min-w-0 items-center gap-1.5">{extra}<span className="truncate">{label}</span></span>
        <span className="font-semibold">{pct} %</span>
      </div>
      <div className="mt-1 h-2 rounded-full bg-line">
        <div className={`h-2 rounded-full ${color} transition-[width] duration-700`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

/** Message selon le score */
function verdict(r: MonResultat) {
  const { bonnes, notees, repondues } = r.score;
  if (!repondues) return { titre: "Vous n'avez pas répondu", ton: "neutre" as const };
  if (!notees) return { titre: "Merci pour votre réponse", ton: "neutre" as const };
  const ratio = bonnes / notees;
  if (ratio === 1) return { titre: notees > 1 ? "Parfait, tout est juste !" : "Bonne réponse !", ton: "ok" as const };
  if (ratio >= 0.5) return { titre: "Bien joué, presque tout est juste", ton: "moyen" as const };
  return { titre: notees > 1 ? "À revoir : regardez la correction" : "Ce n'est pas la bonne réponse", ton: "ko" as const };
}

/** Correction personnelle d'une activité terminée */
export function ResultCard({ r, onClose, compact = false }: { r: MonResultat; onClose?: () => void; compact?: boolean }) {
  const v = verdict(r);
  const graded = r.score.notees > 0;
  const tone = {
    ok: "from-emerald-500 to-green-400",
    moyen: "from-amber-500 to-yellow-400",
    ko: "from-rose-500 to-red-400",
    neutre: "from-brand-600 to-brand-400",
  }[v.ton];

  return (
    <section className={`overflow-hidden rounded-2xl bg-white ${compact ? "ring-1 ring-line" : "mb-5 shadow-lg ring-2 ring-brand-200"}`}>
      <div className={`bg-gradient-to-r ${tone} flex items-center gap-4 px-4 py-4 text-white`}>
        {graded && r.score.repondues > 0 ? (
          <span className="flex h-16 w-16 shrink-0 flex-col items-center justify-center rounded-full bg-white/20 leading-none">
            <span className="text-2xl font-bold">
              {r.score.bonnes}/{r.score.notees}
            </span>
          </span>
        ) : (
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white/20">
            {r.score.repondues ? <IconCheck size={26} /> : <IconX size={22} />}
          </span>
        )}
        <div className="min-w-0 flex-1">
          <p className="text-xs tracking-wide text-white/85 uppercase">
            {TYPE_LABEL[r.type]} · résultat
          </p>
          <p className="text-lg leading-tight font-bold">{v.titre}</p>
          <p className="truncate text-sm text-white/85">{r.titre}</p>
        </div>
        {onClose && (
          <button onClick={onClose} className="rounded-full p-1.5 hover:bg-white/20" aria-label="Fermer le résultat">
            <IconX size={18} />
          </button>
        )}
      </div>

      <div className="space-y-5 p-4">
        {r.questions.map((q, qi) => (
          <div key={q.id}>
            <p className="flex items-start gap-2 font-medium">
              {q.correcte === true && <IconCheck size={18} className="mt-0.5 shrink-0 text-ok" />}
              {q.correcte === false && <IconX size={18} className="mt-0.5 shrink-0 text-bad" />}
              <span>
                {r.questions.length > 1 && <span className="text-muted">{qi + 1}. </span>}
                {q.enonce}
              </span>
            </p>

            {q.choix.length > 0 && (
              <div className="mt-1">
                {q.choix.map((c, i) => (
                  <Bar
                    key={c.id}
                    label={`${c.libelle}${c.mien ? " — votre réponse" : ""}`}
                    pct={c.pct}
                    color={c.est_correct ? "bg-ok" : c.mien ? "bg-bad" : letterMuted(i)}
                    extra={
                      c.est_correct ? (
                        <IconCheck size={14} className="shrink-0 text-ok" />
                      ) : c.mien ? (
                        <IconX size={14} className="shrink-0 text-bad" />
                      ) : (
                        <span className="w-3.5 shrink-0 text-xs text-muted">{c.lettre}</span>
                      )
                    }
                  />
                ))}
                {q.correcte === false && (
                  <p className="mt-2 rounded-lg bg-green-50 px-3 py-2 text-sm text-green-800">
                    Bonne réponse : <strong>{q.choix.filter((c) => c.est_correct).map((c) => c.libelle).join(", ")}</strong>
                  </p>
                )}
                {!q.repondu && q.choix.some((c) => c.est_correct) && (
                  <p className="mt-2 text-sm text-muted">
                    Vous n&apos;avez pas répondu. Bonne réponse : <strong>{q.choix.filter((c) => c.est_correct).map((c) => c.libelle).join(", ")}</strong>
                  </p>
                )}
              </div>
            )}

            {q.maValeur !== null && (
              <p className="mt-1 text-sm">
                Votre note : <strong>{q.maValeur} / 5</strong>
                {q.moyenne !== null && <span className="text-muted"> · moyenne du groupe {q.moyenne.toFixed(1)} / 5</span>}
              </p>
            )}
            {q.monTexte && (
              <p className="mt-1 rounded-lg bg-brand-50 px-3 py-2 text-sm">
                Votre réponse : <strong>{q.monTexte}</strong>
              </p>
            )}
            {q.textes.length > 0 && !compact && (
              <ul className="mt-2 flex flex-wrap gap-1.5">
                {q.textes.slice(0, 20).map((t, i) => (
                  <li key={i} className="rounded-full bg-canvas px-2.5 py-1 text-xs">
                    {t}
                  </li>
                ))}
              </ul>
            )}
          </div>
        ))}
        <p className="text-xs text-muted">{r.participants} participant(s) ont répondu.</p>
      </div>
    </section>
  );
}
