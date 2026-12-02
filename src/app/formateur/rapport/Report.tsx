"use client";

import { useSearchParams } from "next/navigation";
import useSWR from "swr";
import { fetcher } from "@/lib/client";
import { PageTitle } from "../TrainerShell";
import { useCurrent } from "../hooks";
import { TYPE_LABEL } from "../widgets";

type Rapport = {
  synthese: {
    formation: string;
    code_acces: string;
    statut: string;
    demarree_le: string | null;
    terminee_le: string | null;
    nb_participants: number;
    nb_activites: number;
    pct_compris: number | null;
    note_moyenne: number | null;
    nb_temoignages: number;
  } | null;
  meteo: { numero_diapo: number; nb_reponses: number; nb_compris: number; nb_a_revoir: number; nb_perdu: number; pct_perdu: number; alerte: boolean }[];
  reussite: { activite: string; type: string; numero_question: number; enonce: string; nb_reponses: number; pct_reussite: number | null }[];
  presence: { nom: string; prenom: string | null; telephone: string | null; structure: string | null; connecte_le: string; ajoute_manuellement: boolean }[];
};

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="card p-5">
      <p className="text-sm text-muted">{label}</p>
      <p className="mt-1 text-3xl font-semibold">{value}</p>
    </div>
  );
}

/** Rapport de session (F9), alimenté par les vues SQL de la base */
export function Report() {
  const param = useSearchParams().get("session");
  const { data: current } = useCurrent(10000);
  const sessionId = param ?? current?.session.id ?? null;
  const { data: r } = useSWR<Rapport>(sessionId ? `/api/trainer/sessions/${sessionId}/rapport` : null, fetcher, {
    refreshInterval: 10000,
  });

  if (!sessionId) return <PageTitle title="Rapport de session" subtitle="Aucune session pour le moment." />;
  if (!r) return <p className="text-muted">Chargement…</p>;
  const s = r.synthese;
  if (!s) return <PageTitle title="Rapport de session" subtitle="Session introuvable." />;

  const duree =
    s.demarree_le && s.terminee_le
      ? `${Math.round((+new Date(s.terminee_le) - +new Date(s.demarree_le)) / 60000)} min`
      : "—";

  return (
    <>
      <PageTitle
        title="Rapport de session"
        subtitle={`${s.formation} · session ${s.code_acces}`}
        actions={
          <>
            <a className="btn btn-primary" href={`/api/trainer/sessions/${sessionId}/presence?format=pdf`} target="_blank" rel="noreferrer">
              Feuille de présence (PDF)
            </a>
            <a className="btn btn-ghost" href={`/api/trainer/sessions/${sessionId}/presence`}>
              CSV
            </a>
            <button className="btn btn-ghost" onClick={() => window.print()}>
              Imprimer
            </button>
          </>
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <Stat label="Participants" value={s.nb_participants} />
        <Stat label="Durée" value={duree} />
        <Stat label="Activités lancées" value={s.nb_activites} />
        <Stat label="Compréhension" value={s.pct_compris !== null ? `${s.pct_compris} %` : "—"} />
        <Stat label="Satisfaction" value={s.note_moyenne !== null ? `${s.note_moyenne} / 5` : "—"} />
      </div>

      <div className="mt-5 grid grid-cols-1 gap-5 xl:grid-cols-2">
        <section className="card p-5">
          <h2 className="text-lg font-semibold">Compréhension par diapo</h2>
          {r.meteo.length === 0 ? (
            <p className="mt-3 text-muted">Aucun avis enregistré.</p>
          ) : (
            <ul className="mt-4 space-y-3">
              {r.meteo.map((m) => (
                <li key={m.numero_diapo} className="flex items-center gap-3 text-sm">
                  <span className="w-16 shrink-0">Diapo {m.numero_diapo}</span>
                  <div className="flex h-4 flex-1 overflow-hidden rounded-full bg-line" title={`${m.nb_reponses} avis`}>
                    <span className="bg-ok" style={{ width: `${(100 * m.nb_compris) / m.nb_reponses}%` }} />
                    <span className="bg-warn" style={{ width: `${(100 * m.nb_a_revoir) / m.nb_reponses}%` }} />
                    <span className="bg-bad" style={{ width: `${(100 * m.nb_perdu) / m.nb_reponses}%` }} />
                  </div>
                  <span className={`w-24 shrink-0 text-right ${m.alerte ? "font-semibold text-bad" : "text-muted"}`}>
                    {m.pct_perdu} % perdus
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card p-5">
          <h2 className="text-lg font-semibold">Réussite aux activités</h2>
          {r.reussite.length === 0 ? (
            <p className="mt-3 text-muted">Aucune activité lancée.</p>
          ) : (
            <table className="mt-3 w-full text-sm">
              <tbody className="divide-y divide-line">
                {r.reussite.map((q, i) => (
                  <tr key={i}>
                    <td className="py-2 pr-3">
                      <p className="font-medium">{q.enonce}</p>
                      <p className="text-xs text-muted">
                        {q.activite} · {TYPE_LABEL[q.type] ?? q.type}
                      </p>
                    </td>
                    <td className="py-2 text-right whitespace-nowrap text-muted">{q.nb_reponses} rép.</td>
                    <td className="w-20 py-2 text-right font-semibold">{q.pct_reussite !== null ? `${q.pct_reussite} %` : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        <section className="card p-5 xl:col-span-2">
          <h2 className="text-lg font-semibold">Feuille de présence ({r.presence.length})</h2>
          <ul className="mt-3 grid grid-cols-1 gap-x-6 gap-y-1 text-sm sm:grid-cols-2 lg:grid-cols-3">
            {r.presence.map((p, i) => (
              <li key={i} className="flex justify-between gap-2 border-b border-line py-1.5">
                <span>
                  {p.nom.toUpperCase()} {p.prenom ?? ""}
                  {p.structure && <span className="text-muted"> · {p.structure}</span>}
                </span>
                <span className="text-muted">
                  {new Date(p.connecte_le).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}
                </span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </>
  );
}
