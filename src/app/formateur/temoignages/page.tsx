"use client";

import { useState } from "react";
import Link from "next/link";
import { IconStar } from "@/components/Icons";
import { api } from "@/lib/client";
import { PageTitle } from "../TrainerShell";
import { useCurrent } from "../hooks";

const STATUT: Record<string, [string, string]> = {
  a_valider: ["À valider", "bg-amber-50 text-amber-700"],
  valide: ["Publié", "bg-green-50 text-green-700"],
  masque: ["Masqué", "bg-canvas text-muted"],
};

export default function TemoignagesPage() {
  const { data, mutate } = useCurrent(5000);
  const [err, setErr] = useState("");

  if (data === undefined) return <p className="text-muted">Chargement…</p>;
  if (!data) return <PageTitle title="Témoignages" subtitle="Aucune session pour le moment." />;

  const t = data.temoignages;
  const moderate = async (id: string, body: Record<string, unknown>) => {
    setErr("");
    try {
      await api(`/api/trainer/temoignages/${id}`, body, "PATCH");
      mutate();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Erreur");
    }
  };

  return (
    <>
      <PageTitle
        title="Témoignages"
        subtitle={`Session ${data.session.code} · ${t.liste.length} avis${t.moyenne !== null ? ` · ${t.moyenne.toFixed(1)} / 5` : ""}`}
        actions={
          <Link href="/temoignages" className="btn btn-ghost" target="_blank">
            Page publique
          </Link>
        }
      />
      <p className="mb-5 text-muted">
        Un témoignage n&apos;est publié que si le participant l&apos;a accepté <strong>et</strong> que vous l&apos;avez validé.
      </p>
      {err && <p className="mb-4 rounded-lg bg-red-50 p-3 text-bad">{err}</p>}

      {t.liste.length === 0 ? (
        <p className="card p-8 text-center text-muted">Aucun avis pour cette session pour l&apos;instant.</p>
      ) : (
        <ul className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {t.liste.map((x) => (
            <li key={x.id} className="card p-5">
              <div className="flex items-center justify-between gap-2">
                <span className="flex text-brand-500" aria-label={`${x.note_globale} sur 5`}>
                  {[1, 2, 3, 4, 5].map((n) => (
                    <IconStar key={n} size={20} filled={n <= x.note_globale} className={n <= x.note_globale ? "" : "text-brand-200"} />
                  ))}
                </span>
                <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${STATUT[x.statut_moderation][1]}`}>
                  {STATUT[x.statut_moderation][0]}
                  {x.mis_en_avant && " · mis en avant"}
                </span>
              </div>
              <p className="mt-1 text-sm text-muted">
                {x.afficher_nom ? x.auteur : `${x.auteur} (nom non affiché)`} ·{" "}
                {x.consentement_publication ? "accepte la publication" : "ne souhaite pas être publié"}
              </p>
              {(x.note_contenu || x.note_animation || x.note_organisation) && (
                <p className="mt-1 text-xs text-muted">
                  Contenu {x.note_contenu ?? "–"} · Animation {x.note_animation ?? "–"} · Organisation {x.note_organisation ?? "–"}
                </p>
              )}
              {x.ce_que_je_retiens && (
                <p className="mt-3">
                  <span className="text-sm font-semibold">Ce que je retiens : </span>
                  {x.ce_que_je_retiens}
                </p>
              )}
              {x.ce_que_je_vais_appliquer && (
                <p className="mt-2">
                  <span className="text-sm font-semibold">Ce que je vais appliquer : </span>
                  {x.ce_que_je_vais_appliquer}
                </p>
              )}
              <div className="mt-4 flex flex-wrap gap-2">
                {x.statut_moderation !== "valide" && (
                  <button
                    className="btn btn-primary px-3 py-1.5 text-sm"
                    disabled={!x.consentement_publication}
                    title={x.consentement_publication ? "" : "Le participant n'a pas accepté la publication"}
                    onClick={() => moderate(x.id, { statut_moderation: "valide" })}
                  >
                    Valider et publier
                  </button>
                )}
                {x.statut_moderation === "valide" && (
                  <button className="btn btn-ghost px-3 py-1.5 text-sm" onClick={() => moderate(x.id, { mis_en_avant: !x.mis_en_avant })}>
                    {x.mis_en_avant ? "Ne plus mettre en avant" : "Mettre en avant"}
                  </button>
                )}
                {x.statut_moderation !== "masque" && (
                  <button className="btn btn-ghost px-3 py-1.5 text-sm" onClick={() => moderate(x.id, { statut_moderation: "masque" })}>
                    Masquer
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
