"use client";

import { IconCheck, IconList, IconMessage, IconPlus, IconPoll, IconStar, IconTrash, IconTrueFalse } from "@/components/Icons";
import { TYPE_LABEL } from "./widgets";

export type TypeActivite = "flash" | "vrai_faux" | "quiz" | "ouverte" | "auto_evaluation";
export type DraftQuestion = { enonce: string; choix: { libelle: string; est_correct: boolean }[] };
export type DraftActivity = {
  type: TypeActivite;
  titre: string;
  duree_secondes: number | null;
  resultats_anonymes: boolean;
  questions: DraftQuestion[];
};

export const TYPES: { type: TypeActivite; desc: string; icon: React.ReactNode; color: string }[] = [
  { type: "flash", desc: "Une question, plusieurs choix de réponse", icon: <IconPoll size={28} />, color: "bg-violet-600" },
  { type: "vrai_faux", desc: "Deux options pour une réponse rapide", icon: <IconTrueFalse size={28} />, color: "bg-emerald-500" },
  { type: "quiz", desc: "Plusieurs questions à la suite", icon: <IconList size={28} />, color: "bg-brand-400" },
  { type: "ouverte", desc: "Des réponses libres de vos participants", icon: <IconMessage size={28} />, color: "bg-amber-500" },
  { type: "auto_evaluation", desc: "Chacun se situe de 1 à 5", icon: <IconStar size={28} />, color: "bg-sky-500" },
];

import { letterColor } from "@/lib/letters";
export { letterColor };

export function emptyQuestion(type: TypeActivite): DraftQuestion {
  if (type === "vrai_faux") return { enonce: "", choix: [{ libelle: "Vrai", est_correct: false }, { libelle: "Faux", est_correct: false }] };
  if (type === "ouverte" || type === "auto_evaluation") return { enonce: "", choix: [] };
  return { enonce: "", choix: [{ libelle: "", est_correct: false }, { libelle: "", est_correct: false }] };
}

export function emptyActivity(type: TypeActivite = "flash"): DraftActivity {
  return { type, titre: "", duree_secondes: null, resultats_anonymes: true, questions: [emptyQuestion(type)] };
}

export function TypePicker({ value, onChange }: { value: TypeActivite; onChange: (t: TypeActivite) => void }) {
  return (
    <div className="grid grid-cols-2 gap-3">
      {TYPES.map((t) => (
        <button
          key={t.type}
          type="button"
          aria-pressed={value === t.type}
          onClick={() => onChange(t.type)}
          className={`flex flex-col items-center rounded-2xl border-2 p-4 text-center transition ${
            value === t.type ? "border-brand-500 bg-brand-50" : "border-line hover:border-brand-200"
          } ${t.type === "auto_evaluation" ? "col-span-2" : ""}`}
        >
          <span className={`flex h-14 w-14 items-center justify-center rounded-full text-white ${t.color}`}>{t.icon}</span>
          <span className="mt-2 font-semibold">{TYPE_LABEL[t.type]}</span>
          <span className="text-xs text-muted">{t.desc}</span>
        </button>
      ))}
    </div>
  );
}

/** Formulaire de configuration d'une activité (tous types) */
export function ActivityForm({ value, onChange }: { value: DraftActivity; onChange: (v: DraftActivity) => void }) {
  const { type } = value;
  const multi = type === "quiz";
  const hasChoices = type === "flash" || type === "quiz" || type === "vrai_faux";

  const setQ = (i: number, q: DraftQuestion) =>
    onChange({ ...value, questions: value.questions.map((x, j) => (j === i ? q : x)) });

  return (
    <div className="space-y-5">
      {value.questions.map((q, qi) => (
        <div key={qi} className={multi ? "rounded-xl border border-line p-3" : ""}>
          <div className="flex items-center justify-between">
            <label className="label" htmlFor={`q-${qi}`}>
              {multi ? `Question ${qi + 1}` : "Ma question"}
            </label>
            {multi && value.questions.length > 1 && (
              <button
                type="button"
                className="text-muted hover:text-bad"
                aria-label="Supprimer la question"
                onClick={() => onChange({ ...value, questions: value.questions.filter((_, j) => j !== qi) })}
              >
                <IconTrash size={16} />
              </button>
            )}
          </div>
          <input
            id={`q-${qi}`}
            className="input"
            placeholder={type === "auto_evaluation" ? "ex. Je me sens capable d'appliquer cette méthode" : "Votre question"}
            value={q.enonce}
            maxLength={1000}
            onChange={(e) => setQ(qi, { ...q, enonce: e.target.value })}
          />

          {hasChoices && (
            <>
              <p className="label mt-4">
                Choix de réponse{" "}
                <span className="font-normal text-muted">
                  ({type === "quiz" ? "cochez la bonne réponse" : "bonne réponse facultative"})
                </span>
              </p>
              <ul className="space-y-2">
                {q.choix.map((c, ci) => (
                  <li key={ci} className="flex items-center gap-2">
                    <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg font-semibold text-white ${letterColor(ci)}`}>
                      {String.fromCharCode(65 + ci)}
                    </span>
                    <input
                      className="input py-2"
                      value={c.libelle}
                      readOnly={type === "vrai_faux"}
                      maxLength={255}
                      placeholder={`Réponse ${String.fromCharCode(65 + ci)}`}
                      onChange={(e) =>
                        setQ(qi, { ...q, choix: q.choix.map((x, j) => (j === ci ? { ...x, libelle: e.target.value } : x)) })
                      }
                    />
                    <button
                      type="button"
                      title="Bonne réponse"
                      aria-pressed={c.est_correct}
                      onClick={() =>
                        setQ(qi, {
                          ...q,
                          choix: q.choix.map((x, j) => ({ ...x, est_correct: j === ci ? !x.est_correct : false })),
                        })
                      }
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${
                        c.est_correct ? "border-ok bg-ok text-white" : "border-line text-muted hover:text-ok"
                      }`}
                    >
                      <IconCheck size={16} />
                    </button>
                    {type !== "vrai_faux" && q.choix.length > 2 && (
                      <button
                        type="button"
                        className="text-muted hover:text-bad"
                        aria-label="Supprimer la réponse"
                        onClick={() => setQ(qi, { ...q, choix: q.choix.filter((_, j) => j !== ci) })}
                      >
                        <IconTrash size={16} />
                      </button>
                    )}
                  </li>
                ))}
              </ul>
              {type !== "vrai_faux" && q.choix.length < 6 && (
                <button
                  type="button"
                  className="btn mt-3 bg-brand-50 px-4 py-2 text-sm text-brand-600 hover:bg-brand-100"
                  onClick={() => setQ(qi, { ...q, choix: [...q.choix, { libelle: "", est_correct: false }] })}
                >
                  <IconPlus size={16} /> Ajouter une réponse
                </button>
              )}
            </>
          )}
        </div>
      ))}

      {multi && value.questions.length < 20 && (
        <button
          type="button"
          className="btn btn-ghost w-full text-sm"
          onClick={() => onChange({ ...value, questions: [...value.questions, emptyQuestion("quiz")] })}
        >
          <IconPlus size={16} /> Ajouter une question
        </button>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="duree">
            Durée de réponse
          </label>
          <select
            id="duree"
            className="input"
            value={value.duree_secondes ?? ""}
            onChange={(e) => onChange({ ...value, duree_secondes: e.target.value ? Number(e.target.value) : null })}
          >
            <option value="">Sans limite</option>
            {[20, 30, 60, 90, 120, 180, 300].map((s) => (
              <option key={s} value={s}>
                {s < 60 ? `${s} s` : `${s / 60} min`}
              </option>
            ))}
          </select>
        </div>
        <label className="flex items-center gap-2 self-end pb-3 text-sm">
          <input
            type="checkbox"
            checked={value.resultats_anonymes}
            onChange={(e) => onChange({ ...value, resultats_anonymes: e.target.checked })}
          />
          Résultats anonymes
        </label>
      </div>
    </div>
  );
}

export function withType(v: DraftActivity, type: TypeActivite): DraftActivity {
  if (v.type === type) return v;
  const first = v.questions[0] ?? emptyQuestion(type);
  const base = emptyQuestion(type);
  const keepChoices = (type === "flash" || type === "quiz") && (v.type === "flash" || v.type === "quiz");
  return {
    ...v,
    type,
    questions: type === "quiz" && v.type === "quiz" ? v.questions : [{ enonce: first.enonce, choix: keepChoices ? first.choix : base.choix }],
  };
}
