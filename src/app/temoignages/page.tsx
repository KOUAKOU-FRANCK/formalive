"use client";

import Link from "next/link";
import useSWR from "swr";
import { Logo } from "@/components/Logo";
import { IconStar } from "@/components/Icons";
import { fetcher } from "@/lib/client";

type T = {
  id: string;
  formation: string;
  date_session: string | null;
  auteur: string;
  note_globale: number;
  ce_que_je_retiens: string | null;
  ce_que_je_vais_appliquer: string | null;
  mis_en_avant: boolean;
};

/** Page publique (F7.5) : seulement les témoignages consentis ET validés */
export default function PublicTestimonials() {
  const { data } = useSWR<T[]>("/api/temoignages", fetcher);
  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-10">
      <Link href="/">
        <Logo size={36} />
      </Link>
      <h1 className="mt-10 text-4xl font-bold tracking-tight">Votre avis fait avancer la formation</h1>
      <p className="mt-3 text-lg text-muted">Ce que les participants retiennent de nos sessions.</p>

      {!data ? (
        <p className="mt-10 text-muted">Chargement…</p>
      ) : data.length === 0 ? (
        <p className="card mt-10 p-8 text-center text-muted">Aucun témoignage publié pour le moment.</p>
      ) : (
        <ul className="mt-10 columns-1 gap-5 md:columns-2">
          {data.map((t) => (
            <li key={t.id} className={`card mb-5 break-inside-avoid p-6 ${t.mis_en_avant ? "ring-2 ring-brand-300" : ""}`}>
              <span className="flex text-brand-500" aria-label={`${t.note_globale} sur 5`}>
                {[1, 2, 3, 4, 5].map((n) => (
                  <IconStar key={n} size={20} filled={n <= t.note_globale} className={n <= t.note_globale ? "" : "text-brand-200"} />
                ))}
              </span>
              {t.ce_que_je_retiens && <p className="mt-3 text-lg">« {t.ce_que_je_retiens} »</p>}
              {t.ce_que_je_vais_appliquer && (
                <p className="mt-2 text-muted">
                  <span className="font-medium text-ink">Ce que je vais appliquer : </span>
                  {t.ce_que_je_vais_appliquer}
                </p>
              )}
              <p className="mt-4 text-sm text-muted">
                {t.auteur} · {t.formation}
                {t.date_session && ` · ${new Date(t.date_session).toLocaleDateString("fr-FR")}`}
              </p>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
