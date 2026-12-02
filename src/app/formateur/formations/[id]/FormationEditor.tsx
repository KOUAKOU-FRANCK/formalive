"use client";

import { useCallback, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import useSWR from "swr";
import { Slide } from "@/components/Slide";
import { IconChevronLeft, IconPlay, IconPlus, IconStar, IconTrash } from "@/components/Icons";
import { api, fetcher } from "@/lib/client";
import { PageTitle } from "../../TrainerShell";
import { ActivityForm, type DraftActivity, TypePicker, emptyActivity, withType } from "../../ActivityEditor";
import { TYPE_LABEL } from "../../widgets";
import { STATUT_LABEL, StatutBadge } from "../FormationsList";
import { AiQuestions, useAiStatus } from "../../AiQuestions";
import { ContentImport } from "./ContentImport";
import { SlideEditor } from "./SlideEditor";

type Diapo = {
  id: string;
  ordre: number;
  type: "importee" | "creee";
  titre: string | null;
  contenu: string | null;
  image_url: string | null;
  notes_formateur: string | null;
  notes_presentateur: string | null;
  mesurer_comprehension: boolean;
  module_id: string | null;
  mise_en_page?: unknown;
};
type Activite = {
  id: string;
  type: DraftActivity["type"];
  titre: string;
  duree_secondes: number | null;
  resultats_anonymes: boolean;
  activite_questions: { enonce: string; activite_choix: { libelle: string; est_correct: boolean }[] }[];
  _count: { lancements_activite: number };
};
type Formation = {
  id: string;
  titre: string;
  description: string | null;
  objectifs: string | null;
  public_vise: string | null;
  duree_minutes: number | null;
  statut: "brouillon" | "publiee" | "archivee";
  diapos: Diapo[];
  modules: { id: string; titre: string; ordre: number }[];
  activites: Activite[];
  sessions: {
    id: string;
    code_acces: string;
    statut: string;
    titre_groupe: string | null;
    lieu: string | null;
    date_prevue: string | null;
    _count: { participants: number };
  }[];
};

export function FormationEditor() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { data: f, mutate } = useSWR<Formation>(`/api/formations/${id}`, fetcher);
  const [tab, setTab] = useState<"diapos" | "activites" | "infos" | "sessions">("diapos");
  const [err, setErr] = useState("");

  if (!f) return <p className="text-muted">Chargement…</p>;

  const run = async (fn: () => Promise<unknown>) => {
    setErr("");
    try {
      await fn();
      await mutate();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Erreur");
    }
  };

  return (
    <>
      <Link href="/formateur/formations" className="mb-3 inline-flex items-center gap-1 text-sm text-muted hover:text-ink">
        <IconChevronLeft size={16} /> Mes formations
      </Link>
      <PageTitle
        title={f.titre}
        subtitle={[f.public_vise, f.duree_minutes && `${f.duree_minutes} min`].filter(Boolean).join(" · ") || null}
        actions={
          <>
            <StatutBadge statut={f.statut} />
            <button
              className="btn btn-ghost text-sm"
              onClick={() =>
                run(async () => {
                  const copy = await api(`/api/formations/${f.id}`, {});
                  router.push(`/formateur/formations/${copy.id}`);
                })
              }
            >
              Dupliquer
            </button>
          </>
        }
      />
      {err && <p className="mb-4 rounded-lg bg-red-50 p-3 text-bad">{err}</p>}

      <div className="mb-5 flex gap-1 overflow-x-auto rounded-xl bg-white p-1 ring-1 ring-line" role="tablist">
        {(
          [
            ["diapos", `Diapos (${f.diapos.length})`],
            ["activites", `Activités (${f.activites.length})`],
            ["sessions", `Sessions (${f.sessions.length})`],
            ["infos", "Informations"],
          ] as const
        ).map(([k, l]) => (
          <button
            key={k}
            role="tab"
            aria-selected={tab === k}
            onClick={() => setTab(k)}
            className={`rounded-lg px-4 py-2 text-sm font-medium whitespace-nowrap ${tab === k ? "bg-brand-500 text-white" : "hover:bg-canvas"}`}
          >
            {l}
          </button>
        ))}
      </div>

      {tab === "diapos" && (
        <>
          <ContentImport
            formationId={f.id}
            titre={f.titre}
            diapos={f.diapos}
            replaceable={f.sessions.length === 0}
            onDone={() => mutate()}
          />
          <Diapos key={f.diapos.map((d) => d.id).join()} f={f} run={run} />
        </>
      )}
      {tab === "activites" && <Activites f={f} run={run} refresh={() => mutate()} />}
      {tab === "sessions" && <Sessions f={f} run={run} />}
      {tab === "infos" && <Infos f={f} run={run} />}
    </>
  );
}

type Run = (fn: () => Promise<unknown>) => Promise<void>;

// ---------------------------------------------------------------- Diapos
function Diapos({ f, run }: { f: Formation; run: Run }) {
  const [selected, setSelected] = useState(f.diapos[0]?.id ?? "");
  const diapo = f.diapos.find((d) => d.id === selected) ?? f.diapos[0];
  const { data: status } = useAiStatus();
  const dirty = useRef(false);
  const onDirtyChange = useCallback((v: boolean) => {
    dirty.current = v;
  }, []);

  /** Changer de diapo : on prévient si des modifications ne sont pas enregistrées */
  const go = (id: string) => {
    if (id === diapo?.id) return;
    if (dirty.current && !confirm("Les modifications de cette diapo ne sont pas enregistrées. Les abandonner ?")) return;
    dirty.current = false;
    setSelected(id);
  };

  const move = (i: number, dir: -1 | 1) => {
    const ids = f.diapos.map((d) => d.id);
    [ids[i], ids[i + dir]] = [ids[i + dir], ids[i]];
    return run(() => api(`/api/formations/${f.id}/diapos`, { ids }, "PUT"));
  };

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-[220px_minmax(0,1fr)]">
      <aside className="card p-3 lg:max-h-[80vh] lg:overflow-y-auto">
        <ol className="flex gap-2 overflow-x-auto pb-1 lg:block lg:space-y-2 lg:overflow-visible lg:pb-0">
          {f.diapos.map((d, i) => (
            <li key={d.id} className="w-36 shrink-0 lg:w-auto">
              <button
                onClick={() => go(d.id)}
                className={`flex w-full items-start gap-2 rounded-xl p-1.5 text-left ${d.id === diapo?.id ? "bg-brand-50 ring-2 ring-brand-400" : "hover:bg-canvas"}`}
              >
                <span className="w-5 pt-1 text-right text-xs text-muted">{i + 1}</span>
                <span className="min-w-0 flex-1">
                  <Slide slide={d} className="rounded-md ring-1 ring-line" sizes="180px" />
                  <span className="mt-1 line-clamp-1 block text-xs">{d.titre ?? "Sans titre"}</span>
                </span>
              </button>
            </li>
          ))}
        </ol>
        <button
          className="btn btn-ghost mt-3 w-full text-sm"
          onClick={() => {
            if (dirty.current && !confirm("Les modifications de cette diapo ne sont pas enregistrées. Les abandonner ?")) return;
            run(async () => {
              const d = await api(`/api/formations/${f.id}/diapos`, { titre: "Nouvelle diapo", apres_ordre: diapo?.ordre });
              dirty.current = false;
              setSelected(d.id);
            });
          }}
        >
          <IconPlus size={16} /> Nouvelle diapo
        </button>
      </aside>

      {diapo && (
        <SlideEditor
          key={`${diapo.id}:${diapo.mise_en_page ? "libre" : "auto"}`}
          formationId={f.id}
          diapo={diapo}
          index={f.diapos.indexOf(diapo)}
          count={f.diapos.length}
          modules={f.modules}
          storage={!!status?.stockage}
          onDirtyChange={onDirtyChange}
          onSaved={() => run(async () => {})}
          onMove={(dir) => move(f.diapos.indexOf(diapo), dir)}
          onDuplicate={() =>
            run(async () => {
              const copy = await api(`/api/diapos/${diapo.id}/dupliquer`, {});
              dirty.current = false;
              setSelected(copy.id);
            })
          }
          onDelete={() =>
            confirm("Supprimer cette diapo ?") &&
            run(async () => {
              await api(`/api/diapos/${diapo.id}`, undefined, "DELETE");
              dirty.current = false;
              setSelected("");
            })
          }
        />
      )}
    </div>
  );
}

// ---------------------------------------------------------------- Activités
function toDraft(a: Activite): DraftActivity {
  return {
    type: a.type,
    titre: a.titre,
    duree_secondes: a.duree_secondes,
    resultats_anonymes: a.resultats_anonymes,
    questions: a.activite_questions.map((q) => ({
      enonce: q.enonce,
      choix: q.activite_choix.map((c) => ({ libelle: c.libelle, est_correct: c.est_correct })),
    })),
  };
}

function Activites({ f, run, refresh }: { f: Formation; run: Run; refresh: () => void }) {
  const [editing, setEditing] = useState<{ id: string | null; draft: DraftActivity } | null>(null);
  const [ia, setIa] = useState(false);

  if (editing) {
    return (
      <section className="card max-w-3xl p-5">
        <h2 className="mb-4 text-lg font-semibold">{editing.id ? "Modifier l'activité" : "Nouvelle activité"}</h2>
        {!editing.id && (
          <div className="mb-5">
            <TypePicker value={editing.draft.type} onChange={(t) => setEditing({ ...editing, draft: withType(editing.draft, t) })} />
          </div>
        )}
        <label className="label" htmlFor="a-titre">
          Titre (pour la bibliothèque)
        </label>
        <input
          id="a-titre"
          className="input mb-5"
          value={editing.draft.titre}
          maxLength={255}
          placeholder="Par défaut : la première question"
          onChange={(e) => setEditing({ ...editing, draft: { ...editing.draft, titre: e.target.value } })}
        />
        <ActivityForm value={editing.draft} onChange={(draft) => setEditing({ ...editing, draft })} />
        <div className="mt-6 flex gap-2">
          <button
            className="btn btn-primary"
            onClick={() =>
              run(async () => {
                if (editing.id) await api(`/api/activites/${editing.id}`, editing.draft, "PATCH");
                else await api(`/api/formations/${f.id}/activites`, editing.draft);
                setEditing(null);
              })
            }
          >
            Enregistrer
          </button>
          <button className="btn btn-ghost" onClick={() => setEditing(null)}>
            Annuler
          </button>
        </div>
      </section>
    );
  }

  return (
    <div>
      <div className="mb-4 flex flex-wrap gap-2">
        <button className="btn btn-primary" onClick={() => setEditing({ id: null, draft: emptyActivity() })}>
          <IconPlus size={18} /> Nouvelle activité
        </button>
        <button className={`btn ${ia ? "btn-primary" : "btn-ghost"}`} onClick={() => setIa((v) => !v)}>
          <IconStar size={18} /> Proposer des questions avec l&apos;IA
        </button>
      </div>
      {ia && (
        <section className="card mb-5 p-5">
          <h2 className="mb-1 text-lg font-semibold">Questions et évaluations proposées par l&apos;IA</h2>
          <p className="mb-4 text-sm text-muted">
            À partir du contenu de vos diapos. Chaque proposition est modifiable : rien n&apos;est ajouté sans votre validation.
          </p>
          <AiQuestions
            formationId={f.id}
            diapos={f.diapos.map((d) => ({ id: d.id, ordre: d.ordre, titre: d.titre }))}
            focusOptions={["formation", "selection"]}
            onSaved={refresh}
          />
        </section>
      )}
      {f.activites.length === 0 ? (
        <p className="card p-8 text-center text-muted">
          Aucune activité. Préparez vos questions à l&apos;avance pour les lancer en un clic pendant la session.
        </p>
      ) : (
        <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {f.activites.map((a) => (
            <li key={a.id} className="card flex items-start gap-3 p-4">
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{a.titre}</p>
                <p className="mt-0.5 text-sm text-muted">
                  {TYPE_LABEL[a.type]} · {a.activite_questions.length} question(s)
                  {a.duree_secondes && ` · ${a.duree_secondes} s`}
                  {a._count.lancements_activite > 0 && ` · lancée ${a._count.lancements_activite} fois`}
                </p>
              </div>
              {a._count.lancements_activite === 0 && (
                <>
                  <button className="btn btn-ghost px-3 py-1.5 text-sm" onClick={() => setEditing({ id: a.id, draft: toDraft(a) })}>
                    Modifier
                  </button>
                  <button
                    className="btn btn-danger px-3 py-1.5"
                    aria-label="Supprimer"
                    onClick={() => confirm("Supprimer cette activité ?") && run(() => api(`/api/activites/${a.id}`, undefined, "DELETE"))}
                  >
                    <IconTrash size={16} />
                  </button>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- Sessions
function Sessions({ f, run }: { f: Formation; run: Run }) {
  const router = useRouter();
  const [v, setV] = useState({ titre_groupe: "", lieu: "", date_prevue: "", max_participants: 60, seuil_alerte_perdu: 30 });

  const create = (demarrer: boolean) =>
    run(async () => {
      await api(`/api/formations/${f.id}/sessions`, {
        ...v,
        date_prevue: v.date_prevue ? new Date(v.date_prevue).toISOString() : null,
        demarrer,
      });
      router.push("/formateur/session");
    });

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <section className="card p-5">
        <h2 className="text-lg font-semibold">Planifier une session</h2>
        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="label" htmlFor="s-groupe">
              Groupe
            </label>
            <input id="s-groupe" className="input" value={v.titre_groupe} maxLength={200} onChange={(e) => setV({ ...v, titre_groupe: e.target.value })} />
          </div>
          <div>
            <label className="label" htmlFor="s-lieu">
              Lieu
            </label>
            <input id="s-lieu" className="input" value={v.lieu} maxLength={200} onChange={(e) => setV({ ...v, lieu: e.target.value })} />
          </div>
          <div>
            <label className="label" htmlFor="s-date">
              Date prévue
            </label>
            <input id="s-date" type="datetime-local" className="input" value={v.date_prevue} onChange={(e) => setV({ ...v, date_prevue: e.target.value })} />
          </div>
          <div>
            <label className="label" htmlFor="s-max">
              Participants maximum
            </label>
            <input
              id="s-max"
              type="number"
              min={1}
              className="input"
              value={v.max_participants}
              onChange={(e) => setV({ ...v, max_participants: Number(e.target.value) })}
            />
          </div>
          <div>
            <label className="label" htmlFor="s-seuil">
              Alerte « perdu » au-delà de (%)
            </label>
            <input
              id="s-seuil"
              type="number"
              min={1}
              max={100}
              className="input"
              value={v.seuil_alerte_perdu}
              onChange={(e) => setV({ ...v, seuil_alerte_perdu: Number(e.target.value) })}
            />
          </div>
        </div>
        <div className="mt-5 flex flex-wrap gap-2">
          <button className="btn btn-primary" onClick={() => create(true)}>
            <IconPlay size={16} /> Démarrer maintenant
          </button>
          <button className="btn btn-ghost" onClick={() => create(false)}>
            Planifier
          </button>
        </div>
      </section>

      <section className="card p-5">
        <h2 className="text-lg font-semibold">Historique</h2>
        {f.sessions.length === 0 ? (
          <p className="mt-3 text-muted">Aucune session.</p>
        ) : (
          <ul className="mt-3 divide-y divide-line">
            {f.sessions.map((s) => (
              <li key={s.id} className="flex items-center gap-3 py-3">
                <span className="font-mono font-semibold">{s.code_acces}</span>
                <span className="min-w-0 flex-1 truncate text-sm text-muted">
                  {[s.titre_groupe, s.lieu, s.date_prevue && new Date(s.date_prevue).toLocaleDateString("fr-FR")].filter(Boolean).join(" · ")}
                  {` · ${s._count.participants} part.`}
                </span>
                <span title={STATUT_LABEL[s.statut]}>
                  <StatutBadge statut={s.statut} />
                </span>
                {s.statut === "planifiee" ? (
                  <button
                    className="text-sm font-medium text-brand-600"
                    onClick={() =>
                      run(async () => {
                        await api(`/api/trainer/sessions/${s.id}`, { action: "demarrer" });
                        router.push("/formateur/session");
                      })
                    }
                  >
                    Démarrer
                  </button>
                ) : (
                  <Link href={`/formateur/rapport?session=${s.id}`} className="text-sm text-brand-600">
                    Rapport
                  </Link>
                )}
                <a
                  href={`/api/trainer/sessions/${s.id}/presence?format=pdf`}
                  target="_blank"
                  rel="noreferrer"
                  className="text-sm text-brand-600"
                  title="Feuille de présence A4 (PDF)"
                >
                  Présence (PDF)
                </a>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

// ---------------------------------------------------------------- Infos
function Infos({ f, run }: { f: Formation; run: Run }) {
  const router = useRouter();
  const [v, setV] = useState({
    titre: f.titre,
    description: f.description ?? "",
    objectifs: f.objectifs ?? "",
    public_vise: f.public_vise ?? "",
    duree_minutes: f.duree_minutes ?? "",
    statut: f.statut,
  });
  const [module, setModule] = useState("");

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
      <section className="card space-y-4 p-5">
        {(
          [
            ["titre", "Titre", "input"],
            ["public_vise", "Public visé", "input"],
            ["description", "Description", "textarea"],
            ["objectifs", "Objectifs pédagogiques", "textarea"],
          ] as const
        ).map(([k, l, t]) => (
          <div key={k}>
            <label className="label" htmlFor={`f-${k}`}>
              {l}
            </label>
            {t === "input" ? (
              <input id={`f-${k}`} className="input" value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} />
            ) : (
              <textarea id={`f-${k}`} className="input" rows={3} value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} />
            )}
          </div>
        ))}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="f-duree">
              Durée (minutes)
            </label>
            <input id="f-duree" type="number" min={1} className="input" value={v.duree_minutes} onChange={(e) => setV({ ...v, duree_minutes: e.target.value })} />
          </div>
          <div>
            <label className="label" htmlFor="f-statut">
              Statut
            </label>
            <select id="f-statut" className="input" value={v.statut} onChange={(e) => setV({ ...v, statut: e.target.value as Formation["statut"] })}>
              <option value="brouillon">Brouillon</option>
              <option value="publiee">Publiée</option>
              <option value="archivee">Archivée</option>
            </select>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button className="btn btn-primary" onClick={() => run(() => api(`/api/formations/${f.id}`, { ...v, duree_minutes: v.duree_minutes || null }, "PATCH"))}>
            Enregistrer
          </button>
          <button
            className="btn btn-danger"
            onClick={() =>
              confirm("Supprimer cette formation ? Si elle a déjà des sessions, elle sera archivée.") &&
              run(async () => {
                await api(`/api/formations/${f.id}`, undefined, "DELETE");
                router.push("/formateur/formations");
              })
            }
          >
            Supprimer
          </button>
        </div>
      </section>

      <section className="card p-5">
        <h2 className="text-lg font-semibold">Modules (plan)</h2>
        <ol className="mt-3 list-decimal space-y-1 pl-5">
          {f.modules.map((m) => (
            <li key={m.id}>{m.titre}</li>
          ))}
        </ol>
        <form
          className="mt-4 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            run(async () => {
              await api(`/api/formations/${f.id}/modules`, { titre: module });
              setModule("");
            });
          }}
        >
          <input className="input" placeholder="Nouveau module" value={module} onChange={(e) => setModule(e.target.value)} />
          <button className="btn btn-ghost" disabled={!module.trim()}>
            Ajouter
          </button>
        </form>
      </section>
    </div>
  );
}
