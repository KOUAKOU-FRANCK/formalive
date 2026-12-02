"use client";

import { useState } from "react";
import { Avatar } from "@/components/Avatar";
import { IconBook, IconPlus, IconTrash } from "@/components/Icons";
import { api, formatTime } from "@/lib/client";
import { PageTitle } from "../TrainerShell";
import { useCurrent } from "../hooks";
import { SessionCode } from "../widgets";

const NIVEAU: Record<string, [string, string]> = {
  compris: ["Comprend", "bg-green-50 text-green-700"],
  a_revoir: ["Hésite", "bg-amber-50 text-amber-700"],
  perdu: ["Perdu", "bg-red-50 text-bad"],
};

export default function ParticipantsPage() {
  const { data, mutate } = useCurrent(3000);
  const [v, setV] = useState({ prenom: "", nom: "", telephone: "", structure: "" });
  const [err, setErr] = useState("");
  const [lignes, setLignes] = useState(25);

  if (data === undefined) return <p className="text-muted">Chargement…</p>;
  if (!data) return <PageTitle title="Participants" subtitle="Aucune session pour le moment." />;

  const s = data.session;
  const presence = `/api/trainer/sessions/${s.id}/presence`;
  return (
    <>
      <PageTitle
        title="Participants"
        subtitle={`Session ${s.code} · ${data.participants.presents} connecté(s) sur ${data.participants.total} inscrit(s)`}
        actions={
          <>
            <a className="btn btn-primary" href={`${presence}?format=pdf`} target="_blank" rel="noreferrer">
              <IconBook size={18} /> Feuille de présence (PDF)
            </a>
            <a className="btn btn-ghost" href={presence} title="Tableau pour Excel">
              CSV
            </a>
          </>
        }
      />
      {err && <p className="mb-4 rounded-lg bg-red-50 p-3 text-bad">{err}</p>}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <section className="card overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-line text-muted">
              <tr>
                <th className="p-3 pl-4 font-medium">Nom et prénom</th>
                <th className="p-3 font-medium">Téléphone</th>
                <th className="p-3 font-medium">Organisation / structure</th>
                <th className="p-3 font-medium">Arrivée</th>
                <th className="p-3 font-medium">Diapo en cours</th>
                <th className="p-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {data.participants.liste.map((p) => (
                <tr key={p.id}>
                  <td className="p-3 pl-4">
                    <span className="flex items-center gap-3">
                      <span className="relative">
                        <Avatar name={p.nom} size={34} />
                        <span
                          className={`absolute -right-0.5 -bottom-0.5 h-3 w-3 rounded-full ring-2 ring-white ${p.present ? "bg-ok" : "bg-line"}`}
                          title={p.present ? "Connecté" : "Hors ligne"}
                        />
                      </span>
                      <span>
                        <span className="block font-medium">
                          {p.nom_famille.toUpperCase()} {p.prenom ?? ""}
                        </span>
                        {p.ajoute_manuellement && <span className="text-xs text-muted">ajout manuel</span>}
                      </span>
                    </span>
                  </td>
                  <td className="p-3 whitespace-nowrap">
                    {p.telephone ? (
                      <a className="text-brand-700 hover:underline" href={`tel:${p.telephone.replace(/[^\d+]/g, "")}`}>
                        {p.telephone}
                      </a>
                    ) : (
                      <span className="text-muted">—</span>
                    )}
                  </td>
                  <td className="p-3 text-muted">{p.structure ?? "—"}</td>
                  <td className="p-3 text-muted">{formatTime(p.connecte_le)}</td>
                  <td className="p-3">
                    {p.niveau ? (
                      <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${NIVEAU[p.niveau][1]}`}>{NIVEAU[p.niveau][0]}</span>
                    ) : (
                      <span className="text-muted">—</span>
                    )}
                  </td>
                  <td className="p-3 text-right">
                    <button
                      className="text-muted hover:text-bad"
                      title="Supprimer toutes les données de ce participant (droit de suppression)"
                      aria-label={`Supprimer ${p.nom}`}
                      onClick={async () => {
                        if (!confirm(`Supprimer définitivement ${p.nom} et toutes ses données (téléphone, réponses, notes, avis, témoignage) ?`)) return;
                        await api(`/api/trainer/participants/${p.id}`, undefined, "DELETE");
                        mutate();
                      }}
                    >
                      <IconTrash size={18} />
                    </button>
                  </td>
                </tr>
              ))}
              {data.participants.liste.length === 0 && (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-muted">
                    Personne n&apos;a encore rejoint la session.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </section>

        <div className="space-y-5">
          <section className="card space-y-3 p-5">
            <h2 className="font-semibold">Feuille de présence A4</h2>
            <p className="text-sm text-muted">
              En-tête avec la formation, la date, le formateur, le lieu et le groupe ; une ligne par participant avec une case de signature.
            </p>
            <a className="btn btn-primary w-full" href={`${presence}?format=pdf`} target="_blank" rel="noreferrer">
              Ouvrir la feuille (PDF)
            </a>
            <a className="btn btn-ghost w-full text-sm" href={`${presence}?format=pdf&telecharger=1`}>
              Enregistrer le PDF
            </a>
            <div className="border-t border-line pt-3">
              <p className="text-sm font-medium">Fiche vierge à faire remplir sur papier</p>
              <div className="mt-2 flex items-center gap-2">
                <label htmlFor="lignes" className="text-sm text-muted">
                  Lignes
                </label>
                <input
                  id="lignes"
                  type="number"
                  min={5}
                  max={200}
                  className="input w-20 py-1.5"
                  value={lignes}
                  onChange={(e) => setLignes(Number(e.target.value) || 25)}
                />
                <a className="btn btn-ghost flex-1 py-2 text-sm" href={`${presence}?format=pdf&vierge=1&lignes=${lignes}`} target="_blank" rel="noreferrer">
                  Fiche vierge (PDF)
                </a>
              </div>
            </div>
          </section>

          {(s.statut === "en_cours" || s.statut === "planifiee") && (
            <section className="card p-5">
              <h2 className="mb-4 font-semibold">Inviter des participants</h2>
              <SessionCode code={s.code} />
            </section>
          )}

          <form
            className="card space-y-3 p-5"
            onSubmit={async (e) => {
              e.preventDefault();
              setErr("");
              try {
                await api(`/api/trainer/sessions/${s.id}/participants`, v);
                setV({ prenom: "", nom: "", telephone: "", structure: "" });
                mutate();
              } catch (e) {
                setErr(e instanceof Error ? e.message : "Erreur");
              }
            }}
          >
            <h2 className="font-semibold">Ajouter un participant sans téléphone</h2>
            <div className="grid grid-cols-2 gap-2">
              <input className="input" placeholder="Prénom" value={v.prenom} maxLength={120} onChange={(e) => setV({ ...v, prenom: e.target.value })} />
              <input className="input" placeholder="Nom" value={v.nom} maxLength={120} onChange={(e) => setV({ ...v, nom: e.target.value })} required />
            </div>
            <input
              className="input"
              type="tel"
              placeholder="Téléphone (facultatif)"
              value={v.telephone}
              maxLength={30}
              onChange={(e) => setV({ ...v, telephone: e.target.value })}
            />
            <input
              className="input"
              placeholder="Organisation ou structure"
              value={v.structure}
              maxLength={160}
              onChange={(e) => setV({ ...v, structure: e.target.value })}
            />
            <button className="btn btn-ghost w-full" disabled={!v.nom.trim()}>
              <IconPlus size={16} /> Ajouter à la feuille de présence
            </button>
          </form>
        </div>
      </div>
    </>
  );
}
