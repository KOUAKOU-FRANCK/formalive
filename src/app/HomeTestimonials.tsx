"use client";

import Link from "next/link";
import useSWR from "swr";
import { IconStar } from "@/components/Icons";
import { fetcher } from "@/lib/client";

type T = {
  id: string;
  formation: string;
  auteur: string;
  note_globale: number;
  ce_que_je_retiens: string | null;
  ce_que_je_vais_appliquer: string | null;
};

/** Témoignages publiés (consentis et validés) ; la section n'apparaît que s'il y en a */
export function HomeTestimonials() {
  const { data } = useSWR<T[]>("/api/temoignages", fetcher, { revalidateOnFocus: false });
  const list = (data ?? []).filter((t) => t.ce_que_je_retiens || t.ce_que_je_vais_appliquer).slice(0, 3);
  if (!list.length) return null;

  return (
    <section id="temoignages" className="scroll-mt-20 border-t border-white/[0.06] py-24">
      <div className="mx-auto max-w-6xl px-6">
        <p className="text-center text-sm font-semibold tracking-widest text-brand-300 uppercase">Témoignages</p>
        <h2 className="mt-3 text-center text-4xl font-bold tracking-tight sm:text-5xl">Votre avis fait avancer la formation.</h2>
        <ul className="mt-12 grid gap-6 md:grid-cols-3">
          {list.map((t) => (
            <li key={t.id} className="flex flex-col rounded-3xl border border-white/10 bg-white/[0.03] p-7">
              <span className="flex text-amber-300" aria-label={`${t.note_globale} sur 5`}>
                {[1, 2, 3, 4, 5].map((n) => (
                  <IconStar key={n} size={18} filled={n <= t.note_globale} className={n <= t.note_globale ? "" : "text-white/15"} />
                ))}
              </span>
              <p className="mt-4 flex-1 text-lg leading-relaxed text-white/85">« {t.ce_que_je_retiens ?? t.ce_que_je_vais_appliquer} »</p>
              <p className="mt-5 text-sm text-white/45">
                <span className="font-semibold text-white">{t.auteur}</span> · {t.formation}
              </p>
            </li>
          ))}
        </ul>
        <p className="mt-8 text-center">
          <Link href="/temoignages" className="font-medium text-brand-300 hover:text-white">
            Voir tous les témoignages →
          </Link>
        </p>
      </div>
    </section>
  );
}
