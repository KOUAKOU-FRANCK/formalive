"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import useSWR from "swr";
import { IconBook, IconPlay, IconPlus } from "@/components/Icons";
import { api, fetcher } from "@/lib/client";
import { PageTitle } from "../TrainerShell";

type Formation = {
  id: string;
  titre: string;
  description: string | null;
  public_vise: string | null;
  duree_minutes: number | null;
  statut: "brouillon" | "publiee" | "archivee";
  utilisateurs: { nom: string };
  _count: { diapos: number; activites: number; sessions: number };
  sessions: {
    id: string;
    code_acces: string;
    statut: string;
    titre_groupe: string | null;
    date_prevue: string | null;
    _count: { participants: number };
  }[];
};

export const STATUT_LABEL: Record<string, string> = {
  brouillon: "Brouillon",
  publiee: "Publiée",
  archivee: "Archivée",
  planifiee: "Planifiée",
  en_cours: "En cours",
  terminee: "Terminée",
  annulee: "Annulée",
};

export function StatutBadge({ statut }: { statut: string }) {
  const cls: Record<string, string> = {
    brouillon: "bg-canvas text-muted",
    publiee: "bg-green-50 text-green-700",
    archivee: "bg-canvas text-muted",
    planifiee: "bg-brand-50 text-brand-700",
    en_cours: "bg-green-100 text-green-800",
    terminee: "bg-canvas text-muted",
    annulee: "bg-red-50 text-bad",
  };
  return <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${cls[statut] ?? ""}`}>{STATUT_LABEL[statut] ?? statut}</span>;
}

export function FormationsList() {
  const router = useRouter();
  const { data, mutate } = useSWR<Formation[]>("/api/formations", fetcher);
  const [creating, setCreating] = useState(false);
  const [titre, setTitre] = useState("");
  const [err, setErr] = useState("");

  async function start(formationId: string) {
    setErr("");
    try {
      await api(`/api/formations/${formationId}/sessions`, { demarrer: true });
      router.push("/formateur/session");
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Erreur");
    }
  }

  return (
    <>
      <PageTitle
        title="Mes formations"
        subtitle="Préparez vos diaporamas et vos activités, puis lancez une session."
        actions={
          <button className="btn btn-primary" onClick={() => setCreating(true)}>
            <IconPlus size={18} /> Nouvelle formation
          </button>
        }
      />
      {err && <p className="mb-4 rounded-lg bg-red-50 p-3 text-bad">{err}</p>}

      {creating && (
        <form
          className="card mb-6 flex flex-wrap items-end gap-3 p-5"
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              const f = await api("/api/formations", { titre });
              router.push(`/formateur/formations/${f.id}`);
            } catch (e) {
              setErr(e instanceof Error ? e.message : "Erreur");
            }
          }}
        >
          <div className="min-w-64 flex-1">
            <label className="label" htmlFor="titre">
              Titre de la formation
            </label>
            <input id="titre" className="input" value={titre} onChange={(e) => setTitre(e.target.value)} maxLength={200} autoFocus />
          </div>
          <button className="btn btn-primary" disabled={!titre.trim()}>
            Créer
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => setCreating(false)}>
            Annuler
          </button>
        </form>
      )}

      {!data ? (
        <p className="text-muted">Chargement…</p>
      ) : data.length === 0 ? (
        <div className="card p-10 text-center text-muted">Aucune formation. Créez-en une pour commencer.</div>
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 2xl:grid-cols-3">
          {data.map((f) => {
            const active = f.sessions.find((s) => s.statut === "en_cours" || s.statut === "planifiee");
            return (
              <article key={f.id} className="card flex flex-col p-5">
                <div className="flex items-start gap-3">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                    <IconBook />
                  </span>
                  <div className="min-w-0 flex-1">
                    <h2 className="font-semibold">{f.titre}</h2>
                    <p className="mt-0.5 text-sm text-muted">
                      {f._count.diapos} diapos · {f._count.activites} activités · {f._count.sessions} sessions
                    </p>
                  </div>
                  <StatutBadge statut={f.statut} />
                </div>
                {f.description && <p className="mt-3 line-clamp-2 text-sm text-muted">{f.description}</p>}
                {active && (
                  <p className="mt-3 rounded-lg bg-brand-50 px-3 py-2 text-sm text-brand-700">
                    Session {active.code_acces} · {STATUT_LABEL[active.statut].toLowerCase()} · {active._count.participants} participant(s)
                  </p>
                )}
                <div className="mt-auto flex flex-wrap gap-2 pt-5">
                  <Link href={`/formateur/formations/${f.id}`} className="btn btn-ghost flex-1 text-sm">
                    Préparer
                  </Link>
                  {active ? (
                    <Link href="/formateur/session" className="btn btn-primary flex-1 text-sm">
                      Ouvrir la session
                    </Link>
                  ) : (
                    <button className="btn btn-primary flex-1 text-sm" onClick={() => start(f.id)}>
                      <IconPlay size={16} /> Lancer une session
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
      <p className="mt-6 text-sm text-muted">
        <button className="underline" onClick={() => mutate()}>
          Actualiser
        </button>
      </p>
    </>
  );
}
