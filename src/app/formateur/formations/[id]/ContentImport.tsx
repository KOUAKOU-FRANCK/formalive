"use client";

import { useRef, useState } from "react";
import { IconBook, IconExternal, IconPlus, IconStar, IconTrash } from "@/components/Icons";
import { api } from "@/lib/client";
import { exportPptx } from "@/lib/export-pptx";
import { useAiStatus } from "../../AiQuestions";

type Gen = {
  titre: string;
  introduction: string;
  points: string[];
  notes_formateur: string;
  mesurer_comprehension: boolean;
  garder: boolean;
};
type Diapo = Parameters<typeof exportPptx>[1][number];

const toContenu = (d: { introduction: string; points: string[] }) =>
  [d.introduction, ...d.points.filter(Boolean).map((p) => `- ${p}`)].filter(Boolean).join("\n");

/**
 * Ajouter du contenu à une formation :
 * - importer un PowerPoint (.pptx) ;
 * - coller un texte que l'IA transforme en diaporama (proposition à valider) ;
 * - télécharger les diapos au format PowerPoint.
 */
export function ContentImport({
  formationId,
  titre,
  diapos,
  replaceable,
  onDone,
}: {
  formationId: string;
  titre: string;
  diapos: Diapo[];
  replaceable: boolean;
  onDone: () => void;
}) {
  const { data: status } = useAiStatus();
  const [panel, setPanel] = useState<"" | "pptx" | "texte">("");
  const [mode, setMode] = useState<"ajouter" | "remplacer">("ajouter");
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  // Texte -> diapos (IA)
  const [texte, setTexte] = useState("");
  const [nb, setNb] = useState("");
  const [consignes, setConsignes] = useState("");
  const [gen, setGen] = useState<Gen[] | null>(null);

  const modeSelect = (
    <div className="flex flex-wrap gap-4 text-sm">
      <label className="flex items-center gap-2">
        <input type="radio" name="mode" checked={mode === "ajouter"} onChange={() => setMode("ajouter")} />
        Ajouter après les diapos actuelles
      </label>
      <label className={`flex items-center gap-2 ${replaceable ? "" : "opacity-50"}`} title={replaceable ? "" : "Formation déjà utilisée en session"}>
        <input type="radio" name="mode" disabled={!replaceable} checked={mode === "remplacer"} onChange={() => setMode("remplacer")} />
        Remplacer toutes les diapos
      </label>
    </div>
  );

  async function importPptx(file: File) {
    setMsg(null);
    if (!/\.pptx$/i.test(file.name)) {
      setMsg({ ok: false, text: "Choisissez un fichier PowerPoint .pptx (les anciens .ppt doivent être réenregistrés en .pptx)." });
      return;
    }
    try {
      let r: { ajoutees: number; images: number; imagesIgnorees: number; stockage: boolean };
      if (status?.stockage) {
        setBusy("Envoi du fichier…");
        const up: { path: string; token: string; bucket: string } = await api(`/api/formations/${formationId}/import/upload-url`, {
          nom_fichier: file.name,
        });
        const { createClient } = await import("@supabase/supabase-js");
        const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
          auth: { persistSession: false },
        });
        const { error } = await sb.storage.from(up.bucket).uploadToSignedUrl(up.path, up.token, file, {
          contentType: file.type || "application/vnd.openxmlformats-officedocument.presentationml.presentation",
        });
        if (error) throw new Error(`Envoi impossible : ${error.message}`);
        setBusy("Lecture des diapos et des images…");
        r = await api(`/api/formations/${formationId}/import`, { path: up.path, nom_fichier: file.name, mode });
      } else {
        setBusy("Lecture des diapos…");
        const form = new FormData();
        form.append("fichier", file);
        form.append("mode", mode);
        const res = await fetch(`/api/formations/${formationId}/import`, { method: "POST", body: form });
        const body = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(body.error ?? "Import impossible");
        r = body;
      }
      setMsg({
        ok: true,
        text:
          `${r.ajoutees} diapo(s) importée(s)` +
          (r.images ? `, ${r.images} image(s)` : "") +
          (r.imagesIgnorees ? ` — ${r.imagesIgnorees} image(s) non importée(s)${r.stockage ? " (format non pris en charge)" : " (stockage non configuré)"}` : "") +
          ". Les notes du présentateur sont reprises.",
      });
      setPanel("");
      onDone();
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : "Import impossible" });
    } finally {
      setBusy("");
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function generate() {
    setMsg(null);
    setBusy("L'assistant prépare le diaporama… (jusqu'à une minute)");
    try {
      const r: { diapos: Omit<Gen, "garder">[] } = await api(`/api/formations/${formationId}/ia/diapos`, {
        texte,
        nb_diapos: nb ? Number(nb) : null,
        consignes,
      });
      setGen(r.diapos.map((d) => ({ ...d, garder: true })));
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : "Erreur" });
    } finally {
      setBusy("");
    }
  }

  async function saveGenerated() {
    if (!gen) return;
    const kept = gen.filter((d) => d.garder);
    setBusy("Enregistrement…");
    try {
      const r: { ajoutees: number } = await api(`/api/formations/${formationId}/diapos/lot`, {
        mode,
        diapos: kept.map((d) => ({
          titre: d.titre,
          contenu: toContenu(d),
          notes_formateur: d.notes_formateur,
          mesurer_comprehension: d.mesurer_comprehension,
        })),
      });
      setMsg({ ok: true, text: `${r.ajoutees} diapo(s) ajoutée(s) à la formation.` });
      setGen(null);
      setTexte("");
      setPanel("");
      onDone();
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : "Erreur" });
    } finally {
      setBusy("");
    }
  }

  const setG = (i: number, patch: Partial<Gen>) => setGen((g) => g && g.map((d, j) => (j === i ? { ...d, ...patch } : d)));

  return (
    <section className="card mb-5 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <button className={`btn text-sm ${panel === "pptx" ? "btn-primary" : "btn-ghost"}`} onClick={() => setPanel(panel === "pptx" ? "" : "pptx")}>
          <IconBook size={16} /> Importer un PowerPoint
        </button>
        <button className={`btn text-sm ${panel === "texte" ? "btn-primary" : "btn-ghost"}`} onClick={() => setPanel(panel === "texte" ? "" : "texte")}>
          <IconStar size={16} /> Créer à partir d&apos;un texte (IA)
        </button>
        <button
          className="btn btn-ghost ml-auto text-sm"
          disabled={!!busy || !diapos.length}
          onClick={async () => {
            setBusy("Préparation du PowerPoint…");
            try {
              await exportPptx(titre, diapos);
            } catch (e) {
              setMsg({ ok: false, text: `Export impossible : ${e instanceof Error ? e.message : e}` });
            } finally {
              setBusy("");
            }
          }}
        >
          <IconExternal size={16} /> Télécharger en PowerPoint
        </button>
      </div>

      {busy && <p className="mt-3 animate-pulse text-sm text-brand-700">{busy}</p>}
      {msg && <p className={`mt-3 rounded-lg p-3 text-sm ${msg.ok ? "bg-green-50 text-green-800" : "bg-red-50 text-bad"}`}>{msg.text}</p>}

      {panel === "pptx" && (
        <div className="mt-4 space-y-3 border-t border-line pt-4">
          <p className="text-sm text-muted">
            FormaLive reprend le titre, les textes, les notes du présentateur et l&apos;image principale de chaque diapo. La mise en page
            d&apos;origine n&apos;est pas conservée : les diapos s&apos;affichent au format FormaLive et restent modifiables.
            Taille maximale : 50 Mo.
          </p>
          {modeSelect}
          <input
            ref={fileRef}
            type="file"
            accept=".pptx,application/vnd.openxmlformats-officedocument.presentationml.presentation"
            disabled={!!busy}
            onChange={(e) => e.target.files?.[0] && importPptx(e.target.files[0])}
            className="block w-full text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-brand-500 file:px-4 file:py-2 file:font-semibold file:text-white"
          />
        </div>
      )}

      {panel === "texte" && (
        <div className="mt-4 space-y-3 border-t border-line pt-4">
          {status && !status.ia ? (
            <p className="rounded-xl bg-amber-50 p-4 text-sm text-amber-800">
              L&apos;assistant IA n&apos;est pas encore activé : ajoutez une clé <code>GEMINI_API_KEY</code> (gratuite) dans la configuration.
            </p>
          ) : !gen ? (
            <>
              <label className="label" htmlFor="ia-texte">
                Texte de la formation (cours, support, notes…)
              </label>
              <textarea
                id="ia-texte"
                className="input min-h-48"
                value={texte}
                onChange={(e) => setTexte(e.target.value)}
                placeholder="Collez ici votre texte. L'assistant propose un diaporama : vous le relisez avant de l'ajouter."
              />
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted">
                <span>{texte.length.toLocaleString("fr-FR")} caractères</span>
                <label className="cursor-pointer text-brand-600">
                  ou charger un fichier texte (.txt, .md)
                  <input
                    type="file"
                    accept=".txt,.md,text/plain,text/markdown"
                    className="hidden"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (f) setTexte(await f.text());
                    }}
                  />
                </label>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-[160px_1fr]">
                <div>
                  <label className="label" htmlFor="ia-nb">
                    Nombre de diapos
                  </label>
                  <input id="ia-nb" type="number" min={2} max={40} placeholder="auto" className="input" value={nb} onChange={(e) => setNb(e.target.value)} />
                </div>
                <div>
                  <label className="label" htmlFor="ia-cons">
                    Consignes (facultatif)
                  </label>
                  <input
                    id="ia-cons"
                    className="input"
                    maxLength={1000}
                    placeholder="ex. public débutant, ton concret, insister sur les exemples"
                    value={consignes}
                    onChange={(e) => setConsignes(e.target.value)}
                  />
                </div>
              </div>
              <p className="text-xs text-muted">
                Le texte est envoyé à l&apos;assistant IA ({status?.fournisseur ?? "fournisseur externe"}) pour préparer la proposition
                {status?.fournisseur?.includes("gratuite") && " ; en offre gratuite, Google peut utiliser ces contenus pour améliorer ses services"}.
              </p>
              <button className="btn btn-primary" disabled={!!busy || texte.trim().length < 50} onClick={generate}>
                <IconStar size={18} /> Proposer un diaporama
              </button>
            </>
          ) : (
            <>
              <p className="text-sm text-muted">
                Relisez la proposition : modifiez, décochez ce qui ne convient pas, puis ajoutez les diapos. Vous pourrez encore tout modifier ensuite.
              </p>
              <ol className="space-y-3">
                {gen.map((d, i) => (
                  <li key={i} className={`rounded-xl border p-3 ${d.garder ? "border-brand-200" : "border-line opacity-50"}`}>
                    <div className="flex items-center gap-3">
                      <input type="checkbox" checked={d.garder} onChange={(e) => setG(i, { garder: e.target.checked })} aria-label={`Garder la diapo ${i + 1}`} />
                      <span className="w-6 text-sm text-muted">{i + 1}</span>
                      <input className="input py-1.5 font-semibold" value={d.titre} maxLength={255} onChange={(e) => setG(i, { titre: e.target.value })} />
                    </div>
                    {d.garder && (
                      <div className="mt-2 grid grid-cols-1 gap-2 pl-14 lg:grid-cols-2">
                        <textarea
                          className="input text-sm"
                          rows={4}
                          value={toContenu(d)}
                          onChange={(e) => {
                            const lines = e.target.value.split("\n");
                            setG(i, {
                              introduction: lines.filter((l) => !l.startsWith("- ")).join(" ").trim(),
                              points: lines.filter((l) => l.startsWith("- ")).map((l) => l.slice(2)),
                            });
                          }}
                        />
                        <textarea
                          className="input bg-note text-sm"
                          rows={4}
                          value={d.notes_formateur}
                          placeholder="Notes du formateur"
                          onChange={(e) => setG(i, { notes_formateur: e.target.value })}
                        />
                      </div>
                    )}
                  </li>
                ))}
              </ol>
              {modeSelect}
              <div className="flex flex-wrap gap-2">
                <button className="btn btn-primary" disabled={!!busy || !gen.some((d) => d.garder)} onClick={saveGenerated}>
                  <IconPlus size={18} /> Ajouter {gen.filter((d) => d.garder).length} diapo(s)
                </button>
                <button className="btn btn-ghost" disabled={!!busy} onClick={generate}>
                  <IconStar size={16} /> Nouvelle proposition
                </button>
                <button className="btn btn-danger" onClick={() => setGen(null)}>
                  <IconTrash size={16} /> Abandonner
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </section>
  );
}
