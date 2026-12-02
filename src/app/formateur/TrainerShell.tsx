"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Logo } from "@/components/Logo";
import { Avatar } from "@/components/Avatar";
import {
  IconBook,
  IconChart,
  IconChevronDown,
  IconGear,
  IconList,
  IconLogout,
  IconMessage,
  IconPlay,
  IconUsers,
  IconX,
} from "@/components/Icons";
import { ApiError, api } from "@/lib/client";
import { useCurrent, useMe } from "./hooks";

const NAV = [
  { href: "/formateur/session", label: "Session en cours", icon: IconPlay },
  { href: "/formateur/formations", label: "Mes formations", icon: IconBook },
  { href: "/formateur/activites", label: "Activités en direct", icon: IconChart },
  { href: "/formateur/participants", label: "Participants", icon: IconUsers },
  { href: "/formateur/temoignages", label: "Témoignages", icon: IconMessage },
  { href: "/formateur/rapport", label: "Rapport", icon: IconList },
  { href: "/formateur/parametres", label: "Paramètres", icon: IconGear },
];

export function TrainerShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { data: me, error } = useMe();
  const { data: current } = useCurrent(5000);
  const [menu, setMenu] = useState(false);
  const [drawer, setDrawer] = useState(false);

  useEffect(() => {
    if (error instanceof ApiError && error.status === 401) {
      router.replace(`/connexion?suite=${encodeURIComponent(pathname)}`);
    }
  }, [error, pathname, router]);

  const sidebar = (
    <nav className="flex h-full flex-col bg-gradient-to-b from-navy-800 to-navy-900 text-white/85">
      <div className="px-6 pt-6 pb-8">
        <Logo size={34} light />
      </div>
      <ul className="space-y-1 pr-3">
        {NAV.map(({ href, label, icon: Icon }) => {
          const active = pathname === href || pathname.startsWith(href + "/");
          return (
            <li key={href}>
              <Link
                href={href}
                onClick={() => setDrawer(false)}
                className={`flex items-center gap-3 rounded-r-xl border-l-4 px-5 py-3 transition ${
                  active
                    ? "border-brand-400 bg-brand-500/90 font-medium text-white shadow-lg shadow-black/20"
                    : "border-transparent hover:bg-white/5"
                }`}
              >
                <Icon size={20} />
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
      <div className="mt-auto px-6 pb-6">
        <Image src="/images/illustration-formateur.png" alt="" width={160} height={138} className="mb-4 w-40 opacity-70" />
        <p className="text-xl leading-snug font-medium text-white/40">
          Former
          <br />
          Échanger
          <br />
          Progresser ensemble
        </p>
      </div>
    </nav>
  );

  return (
    <div className="flex min-h-dvh flex-1">
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 lg:block">{sidebar}</aside>
      {drawer && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true">
          <button className="absolute inset-0 bg-ink/50" aria-label="Fermer le menu" onClick={() => setDrawer(false)} />
          <aside className="relative h-full w-72">
            {sidebar}
            <button className="absolute top-5 right-4 text-white" onClick={() => setDrawer(false)} aria-label="Fermer">
              <IconX />
            </button>
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center gap-4 border-b border-line bg-white/70 px-4 py-3 backdrop-blur sm:px-8">
          <button className="rounded-lg p-2 hover:bg-canvas lg:hidden" onClick={() => setDrawer(true)} aria-label="Ouvrir le menu">
            <IconList />
          </button>
          <div className="flex-1" />
          {current && (
            <span className="hidden items-center gap-2 text-muted sm:flex">
              <IconUsers size={20} /> {current.participants.presents} participants
            </span>
          )}
          <span className="hidden h-8 w-px bg-line sm:block" />
          <div className="relative">
            <button className="flex items-center gap-3" onClick={() => setMenu((m) => !m)} aria-expanded={menu}>
              {me && <Avatar name={me.nom} size={44} />}
              <span className="hidden text-left sm:block">
                <span className="block leading-tight font-semibold">{me?.nom ?? "…"}</span>
                <span className="block text-sm text-muted">{me?.role === "admin" ? "Administrateur" : "Formateur"}</span>
              </span>
              <IconChevronDown size={18} className="text-muted" />
            </button>
            {menu && (
              <div className="card absolute right-0 z-30 mt-2 w-52 p-1">
                <Link href="/formateur/parametres" className="block rounded-lg px-3 py-2 hover:bg-canvas" onClick={() => setMenu(false)}>
                  Paramètres
                </Link>
                <button
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-bad hover:bg-red-50"
                  onClick={async () => {
                    await api("/api/auth/logout");
                    router.replace("/connexion");
                  }}
                >
                  <IconLogout size={18} /> Se déconnecter
                </button>
              </div>
            )}
          </div>
        </header>
        <main className="flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}

/** Titre et sous-titre de page, à la manière de la maquette */
export function PageTitle({ title, subtitle, actions }: { title: string; subtitle?: string | null; actions?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="text-3xl font-bold tracking-tight">{title}</h1>
        {subtitle && <p className="mt-1 text-lg text-muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}
