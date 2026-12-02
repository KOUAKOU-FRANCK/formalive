"use client";

import { useState } from "react";
import useSWR from "swr";
import { IconCheck, IconPlay, IconStar, IconTrash } from "@/components/Icons";
import { api, fetcher } from "@/lib/client";
import { ActivityForm, type DraftActivity, type TypeActivite } from "./ActivityEditor";
import { TYPE_LABEL } from "./widgets";

export type AiStatus = { ia: boolean; fournisseur: string | null; stockage: boolean };
export const useAiStatus = () => useSWR<AiStatus>("/api/ia/statut", fetcher, { revalidateOnFocus: false });

type Proposal = {
  type: TypeActivite;
  titre: string;
  objectif: string;
  diapo_ordre: number;
  diapo_suggeree_id: string | null;
  questions: { enonce: string; choix: { libelle: string; est_correct: boolean }[]; explication: string }[];
};
type Item = { key: number; p: Proposal; draft: DraftActivity; state: "idle" | "saving" | "saved" | "launched"; err?: string };

type Focus = "formation" | "selection" | "courante" | "difficiles";
const ALL_TYPES: TypeActivite[] = ["quiz", "flash", "vrai_faux", "ouverte", "auto_evaluation"];

/**
 * Propositions de questions et d'évaluations par l'IA.
 * Chaque proposition est modifiable, puis validée par le formateur (enregistrée dans la
 * bibliothèque de la formation) et, en session, lancée directement.
 */
export function AiQuestions({
  formationId,
  sessionId,
  diapos,
  focusOptions,
  onSaved,
  canLaunch = false,
  initialFocus,
}: {
  formationId: string;
  sessionId?: string | null;
  diapos?: { id: string; ordre: number; titre: string | null }[];
  focusOptions: Focus[];
  onSaved?: () => void;
  canLaunch?: boolean;
  initialFocus?: Focus;
}) {
  const { data: status } = useAiStatus();
  const [focus, setFocus] = useState<Focus>(initialFocus ?? focusOptions[0]);
  const [types, setTypes] = useState<TypeActivite[]>(["quiz", "flash", "vrai_faux"]);
  const [nombre, setNombre] = useState(3);
  const [consignes, setConsignes] = useState("");
  const [selection, setSelection] = useState<string[]>([]);
  const [items, setItems] = useState<Item[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  if (status && !status.ia) {
    return (
      <p className="rounded-xl bg-amber-50 p-4 text-sm text-amber-800">
        L&apos;assistant IA n&apos;est pas encore activé : ajoutez une clé <code>GEMINI_API_KEY</code> (gratuite) dans la configuration.
      </p>
    );
  }

  async function propose() {
    setBusy(true);
    setErr("");
    try {
      const r: { propositions: Proposal[] } = await api(`/api/formations/${formationId}/ia/questions`, {
        nombre,
        types,
        focus,
        consignes,
        session_id: sessionId ?? null,
        diapo_ids: focus === "selection" ? selection : undefined,
      });
      if (!r.propositions.length) setErr("Aucune proposition : essayez d'autres types ou d'autres diapos.");
      setItems(
        r.propositions.map((p, i) => ({
          key: Date.now() + i,
          p,
          state: "idle",
          draft: {
            type: p.type,
            titre: p.titre,
            duree_secondes: p.type === "quiz" ? 180 : p.type === "ouverte" ? 120 : 45,
            resultats_anonymes: true,
            questions: p.questions.map((q) => ({ enonce: q.enonce, choix: q.choix })),
          },
        })),
      );
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Erreur");
    } finally {
      setBusy(false);
    }
  }

  const update = (key: number, patch: Partial<Item>) =>
    setItems((list) => list.map((it) => (it.key === key ? { ...it, ...patch } : it)));

  async function validate(it: Item, launch: boolean) {
    update(it.key, { state: "saving", err: undefined });
    try {
      const a: { id: string } = await api(`/api/formations/${formationId}/activites`, {
        ...it.draft,
        diapo_suggeree_id: it.p.diapo_suggeree_id,
      });
      if (launch && sessionId) await api(`/api/trainer/sessions/${sessionId}/lancements`, { activite_id: a.id });
      update(it.key, { state: launch ? "launched" : "saved" });
      onSaved?.();
    } catch (e) {
      update(it.key, { state: "idle", err: e instanceof Error ? e.message : "Erreur" });
    }
  }

  const FOCUS_LABEL: Record<Focus, string> = {
    formation: "Toute la formation (évaluation)",
    selection: "Diapos choisies",
    courante: "Diapo en cours",
    difficiles: "Diapos où le groupe est perdu",
  };

  return (
    <div>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div>
          <label className="label" htmlFor="ia-focus">
            Sur quoi porter les questions ?
          </label>
          <select id="ia-focus" className="input" value={focus} onChange={(e) => setFocus(e.target.value as Focus)}>
            {focusOptions.map((f) => (
              <option key={f} value={f}>
                {FOCUS_LABEL[f]}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="ia-nombre">
            Nombre de propositions
          </label>
          <input id="ia-nombre" type="number" min={1} max={10} className="input" value={nombre} onChange={(e) => setNombre(Number(e.target.value))} />
        </div>
      </div>

      {focus === "selection" && diapos && (
        <div className="mt-3 flex max-h-40 flex-wrap gap-2 overflow-y-auto">
          {diapos.map((d) => {
            const on = selection.includes(d.id);
            return (
              <button
                key={d.id}
                type="button"
                aria-pressed={on}
                onClick={() => setSelection((s) => (on ? s.filter((x) => x !== d.id) : [...s, d.id]))}
                className={`rounded-full px-3 py-1 text-sm ${on ? "bg-brand-500 text-white" : "bg-canvas hover:bg-brand-50"}`}
              >
                {d.ordre}. {d.titre ?? "Sans titre"}
              </button>
            );
          })}
        </div>
      )}

      <p className="label mt-4">Types d&apos;activités</p>
      <div className="flex flex-wrap gap-2">
        {ALL_TYPES.map((t) => {
          const on = types.includes(t);
          return (
            <button
              key={t}
              type="button"
              aria-pressed={on}
              onClick={() => setTypes((s) => (on ? s.filter((x) => x !== t) : [...s, t]))}
              className={`rounded-full px-3 py-1 text-sm ${on ? "bg-brand-500 text-white" : "bg-canvas hover:bg-brand-50"}`}
            >
              {TYPE_LABEL[t]}
            </button>
          );
        })}
      </div>

      <label className="label mt-4" htmlFor="ia-consignes">
        Consignes (facultatif)
      </label>
      <input
        id="ia-consignes"
        className="input"
        maxLength={500}
        placeholder="ex. niveau débutant, cas pratiques du service public…"
        value={consignes}
        onChange={(e) => setConsignes(e.target.value)}
      />

      {status?.fournisseur && (
        <p className="mt-3 text-xs text-muted">
          Le contenu des diapos (jamais les noms des participants) est envoyé à l&apos;assistant IA : {status.fournisseur}
          {status.fournisseur.includes("gratuite") && " — en offre gratuite, Google peut utiliser ces contenus pour améliorer ses services"}.
        </p>
      )}
      {err && <p className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-bad">{err}</p>}
      <button className="btn btn-primary mt-4" disabled={busy || !types.length} onClick={propose}>
        <IconStar size={18} /> {busy ? "L'assistant prépare des questions… (jusqu'à une minute)" : "Proposer des questions"}
      </button>

      {items.length > 0 && (
        <ul className="mt-6 space-y-4">
          {items.map((it) => (
            <li key={it.key} className={`rounded-2xl border p-4 ${it.state === "idle" || it.state === "saving" ? "border-brand-200 bg-brand-50/30" : "border-line opacity-70"}`}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold tracking-wide text-brand-600 uppercase">
                    Proposition IA · {TYPE_LABEL[it.p.type]}
                    {it.p.diapo_ordre > 0 && ` · diapo ${it.p.diapo_ordre}`}
                  </p>
                  <p className="mt-1 text-sm text-muted">{it.p.objectif}</p>
                </div>
                {it.state === "saved" && <span className="text-sm font-medium text-ok">✓ Ajoutée à la bibliothèque</span>}
                {it.state === "launched" && <span className="text-sm font-medium text-ok">✓ Lancée auprès des participants</span>}
              </div>

              {(it.state === "idle" || it.state === "saving") && (
                <>
                  <div className="mt-4">
                    <ActivityForm value={it.draft} onChange={(draft) => update(it.key, { draft })} />
                  </div>
                  {it.p.questions.some((q) => q.explication) && (
                    <details className="mt-3 text-sm">
                      <summary className="cursor-pointer text-brand-600">Explications des réponses (pour vous)</summary>
                      <ul className="mt-2 list-disc space-y-1 pl-5 text-muted">
                        {it.p.questions.map((q, i) => q.explication && <li key={i}>{q.explication}</li>)}
                      </ul>
                    </details>
                  )}
                  {it.err && <p className="mt-2 text-sm text-bad">{it.err}</p>}
                  <div className="mt-4 flex flex-wrap gap-2">
                    <button className="btn btn-ghost text-sm" disabled={it.state === "saving"} onClick={() => validate(it, false)}>
                      <IconCheck size={16} /> Valider
                    </button>
                    {canLaunch && (
                      <button className="btn btn-primary text-sm" disabled={it.state === "saving"} onClick={() => validate(it, true)}>
                        <IconPlay size={16} /> Valider et lancer
                      </button>
                    )}
                    <button
                      className="btn btn-danger text-sm"
                      onClick={() => setItems((list) => list.filter((x) => x.key !== it.key))}
                    >
                      <IconTrash size={16} /> Rejeter
                    </button>
                  </div>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
