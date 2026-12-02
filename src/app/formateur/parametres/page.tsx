"use client";

import { useState } from "react";
import useSWR from "swr";
import { api, fetcher } from "@/lib/client";
import { PageTitle } from "../TrainerShell";
import { useCurrent, useMe } from "../hooks";

function Msg({ m }: { m: { ok: boolean; text: string } | null }) {
  if (!m) return null;
  return <p className={`text-sm ${m.ok ? "text-ok" : "text-bad"}`}>{m.text}</p>;
}

export default function SettingsPage() {
  const { data: me, mutate: mutateMe } = useMe();
  const { data: current, mutate: mutateCurrent } = useCurrent(10000);

  return (
    <>
      <PageTitle title="Paramètres" />
      <div className="grid grid-cols-1 max-w-5xl gap-5 lg:grid-cols-2">
        {me && <Profile nom={me.nom} email={me.email} onSaved={() => mutateMe()} />}
        {current && (current.session.statut === "en_cours" || current.session.statut === "planifiee") && (
          <SessionSettings
            key={current.session.id}
            id={current.session.id}
            code={current.session.code}
            seuil={current.session.seuil_alerte_perdu}
            max={current.session.max_participants}
            onSaved={() => mutateCurrent()}
          />
        )}
        {me?.role === "admin" && <Users />}
      </div>
    </>
  );
}

function Profile({ nom: initial, email, onSaved }: { nom: string; email: string; onSaved: () => void }) {
  const [nom, setNom] = useState(initial);
  const [currentPassword, setCurrent] = useState("");
  const [newPassword, setNew] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  return (
    <form
      className="card space-y-4 p-5"
      onSubmit={async (e) => {
        e.preventDefault();
        try {
          await api("/api/auth/me", { nom, currentPassword, newPassword }, "PATCH");
          setCurrent("");
          setNew("");
          setMsg({ ok: true, text: "Profil enregistré." });
          onSaved();
        } catch (e) {
          setMsg({ ok: false, text: e instanceof Error ? e.message : "Erreur" });
        }
      }}
    >
      <h2 className="text-lg font-semibold">Mon profil</h2>
      <p className="text-sm text-muted">{email}</p>
      <div>
        <label className="label" htmlFor="p-nom">
          Nom affiché
        </label>
        <input id="p-nom" className="input" value={nom} maxLength={120} onChange={(e) => setNom(e.target.value)} />
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="p-cur">
            Mot de passe actuel
          </label>
          <input id="p-cur" type="password" className="input" autoComplete="current-password" value={currentPassword} onChange={(e) => setCurrent(e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="p-new">
            Nouveau mot de passe
          </label>
          <input id="p-new" type="password" className="input" autoComplete="new-password" minLength={8} value={newPassword} onChange={(e) => setNew(e.target.value)} />
        </div>
      </div>
      <Msg m={msg} />
      <button className="btn btn-primary">Enregistrer</button>
    </form>
  );
}

function SessionSettings({ id, code, seuil: s0, max: m0, onSaved }: { id: string; code: string; seuil: number; max: number; onSaved: () => void }) {
  const [seuil, setSeuil] = useState(s0);
  const [max, setMax] = useState(m0);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  return (
    <form
      className="card space-y-4 p-5"
      onSubmit={async (e) => {
        e.preventDefault();
        try {
          await api(`/api/trainer/sessions/${id}`, { action: "parametres", seuil_alerte_perdu: seuil, max_participants: max });
          setMsg({ ok: true, text: "Réglages enregistrés." });
          onSaved();
        } catch (e) {
          setMsg({ ok: false, text: e instanceof Error ? e.message : "Erreur" });
        }
      }}
    >
      <h2 className="text-lg font-semibold">Session {code}</h2>
      <div>
        <label className="label" htmlFor="s-seuil">
          Alerte quand plus de … % des participants sont perdus
        </label>
        <input id="s-seuil" type="number" min={1} max={100} className="input" value={seuil} onChange={(e) => setSeuil(Number(e.target.value))} />
      </div>
      <div>
        <label className="label" htmlFor="s-max">
          Nombre maximum de participants
        </label>
        <input id="s-max" type="number" min={1} className="input" value={max} onChange={(e) => setMax(Number(e.target.value))} />
      </div>
      <Msg m={msg} />
      <button className="btn btn-primary">Enregistrer</button>
    </form>
  );
}

type U = { id: string; nom: string; email: string; role: string; actif: boolean; derniere_connexion: string | null };

function Users() {
  const { data, mutate } = useSWR<U[]>("/api/admin/utilisateurs", fetcher);
  const [v, setV] = useState({ nom: "", email: "", password: "", role: "formateur" });
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  return (
    <section className="card p-5 lg:col-span-2">
      <h2 className="text-lg font-semibold">Comptes (administration)</h2>
      <ul className="mt-3 divide-y divide-line">
        {data?.map((u) => (
          <li key={u.id} className="flex flex-wrap items-center gap-3 py-3 text-sm">
            <span className="min-w-40 flex-1 font-medium">{u.nom}</span>
            <span className="min-w-48 flex-1 text-muted">{u.email}</span>
            <span className="w-24">{u.role === "admin" ? "Admin" : "Formateur"}</span>
            <span className="w-40 text-muted">
              {u.derniere_connexion ? new Date(u.derniere_connexion).toLocaleString("fr-FR") : "Jamais connecté"}
            </span>
            <button
              className={`btn px-3 py-1 text-xs ${u.actif ? "btn-ghost" : "btn-danger"}`}
              onClick={async () => {
                try {
                  await api(`/api/admin/utilisateurs/${u.id}`, { actif: !u.actif }, "PATCH");
                  mutate();
                } catch (e) {
                  setMsg({ ok: false, text: e instanceof Error ? e.message : "Erreur" });
                }
              }}
            >
              {u.actif ? "Actif" : "Désactivé"}
            </button>
          </li>
        ))}
      </ul>
      <form
        className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-[1fr_1fr_1fr_auto_auto]"
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            await api("/api/admin/utilisateurs", v);
            setV({ nom: "", email: "", password: "", role: "formateur" });
            setMsg({ ok: true, text: "Compte créé." });
            mutate();
          } catch (e) {
            setMsg({ ok: false, text: e instanceof Error ? e.message : "Erreur" });
          }
        }}
      >
        <input className="input" placeholder="Nom" value={v.nom} onChange={(e) => setV({ ...v, nom: e.target.value })} required />
        <input className="input" type="email" placeholder="Email" value={v.email} onChange={(e) => setV({ ...v, email: e.target.value })} required />
        <input
          className="input"
          type="password"
          placeholder="Mot de passe (8+)"
          minLength={8}
          autoComplete="new-password"
          value={v.password}
          onChange={(e) => setV({ ...v, password: e.target.value })}
          required
        />
        <select className="input" value={v.role} onChange={(e) => setV({ ...v, role: e.target.value })}>
          <option value="formateur">Formateur</option>
          <option value="admin">Admin</option>
        </select>
        <button className="btn btn-primary">Créer</button>
      </form>
      <div className="mt-2">
        <Msg m={msg} />
      </div>
    </section>
  );
}
