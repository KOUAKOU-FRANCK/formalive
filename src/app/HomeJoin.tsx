"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { IconChevronRight, IconHash } from "@/components/Icons";

/** Saisie du code de session directement depuis l'accueil */
export function HomeJoin({ dark = false }: { dark?: boolean }) {
  const router = useRouter();
  const [code, setCode] = useState("");
  const clean = code.replace(/\s+/g, "").toUpperCase();

  return (
    <form
      className={`flex w-full max-w-md items-center gap-2 rounded-2xl p-2 shadow-xl ${dark ? "bg-white/10 ring-1 ring-white/20" : "bg-white ring-1 ring-line"}`}
      onSubmit={(e) => {
        e.preventDefault();
        router.push(clean ? `/rejoindre?code=${encodeURIComponent(clean)}` : "/rejoindre");
      }}
    >
      <span className={`ml-2 shrink-0 ${dark ? "text-white/70" : "text-brand-500"}`}>
        <IconHash size={22} />
      </span>
      <label htmlFor={dark ? "code-cta" : "code-accueil"} className="sr-only">
        Code de session
      </label>
      <input
        id={dark ? "code-cta" : "code-accueil"}
        value={code}
        onChange={(e) => setCode(e.target.value.toUpperCase())}
        maxLength={6}
        autoComplete="off"
        autoCapitalize="characters"
        placeholder="Code de session"
        className={`min-w-0 flex-1 bg-transparent py-2 font-mono text-lg tracking-[0.25em] uppercase outline-none placeholder:font-sans placeholder:text-base placeholder:tracking-normal ${dark ? "text-white placeholder:text-white/60" : "text-ink placeholder:text-muted"}`}
      />
      <button className="btn btn-primary shrink-0 px-5 py-3">
        Rejoindre <IconChevronRight size={18} />
      </button>
    </form>
  );
}
