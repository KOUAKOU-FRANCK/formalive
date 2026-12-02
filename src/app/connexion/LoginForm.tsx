"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Logo } from "@/components/Logo";
import { api } from "@/lib/client";

export function LoginForm() {
  const router = useRouter();
  const next = useSearchParams().get("suite");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  return (
    <main className="flex flex-1 items-center justify-center bg-gradient-to-br from-navy-900 via-navy-800 to-navy-700 p-4">
      <form
        className="card w-full max-w-sm p-8"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setErr("");
          try {
            await api("/api/auth/login", { email, password });
            router.replace(next && next.startsWith("/formateur") ? next : "/formateur/session");
          } catch (e) {
            setErr(e instanceof Error ? e.message : "Erreur");
            setBusy(false);
          }
        }}
      >
        <Logo size={36} />
        <h1 className="mt-8 text-2xl font-bold">Espace formateur</h1>
        <p className="mt-1 text-muted">Connectez-vous pour animer vos sessions.</p>

        <label htmlFor="email" className="label mt-6">
          Email
        </label>
        <input id="email" type="email" className="input" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        <label htmlFor="password" className="label mt-4">
          Mot de passe
        </label>
        <input
          id="password"
          type="password"
          className="input"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />
        {err && <p role="alert" className="mt-3 text-sm text-bad">{err}</p>}
        <button className="btn btn-primary mt-6 w-full" disabled={busy}>
          {busy ? "Connexion…" : "Se connecter"}
        </button>
        <p className="mt-6 text-center text-sm text-muted">
          Participant ?{" "}
          <Link href="/rejoindre" className="font-medium text-brand-600">
            Rejoindre une session
          </Link>
        </p>
      </form>
    </main>
  );
}
