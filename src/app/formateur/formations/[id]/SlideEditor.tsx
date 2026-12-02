"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { LayoutView, boxStyle, textStyle } from "@/components/LayoutView";
import {
  IconBack,
  IconChevronLeft,
  IconChevronRight,
  IconCircle,
  IconCopy,
  IconFront,
  IconImage,
  IconLayout,
  IconLine,
  IconPalette,
  IconRedo,
  IconRounded,
  IconSquare,
  IconTrash,
  IconType,
  IconUndo,
} from "@/components/Icons";
import { api } from "@/lib/client";
import {
  DISPOSITIONS,
  type DispositionId,
  FONTS,
  type LayoutElement,
  type SlideLayout,
  THEMES,
  type Theme,
  applyTheme,
  disposition,
  extractText,
  imageEl,
  layoutFromSimple,
  newId,
  parseContenuText,
  parseLayout,
  shapeEl,
  textEl,
} from "@/lib/layout";
import { uploadSlideImage } from "@/lib/upload-image";

export type EditorDiapo = {
  id: string;
  ordre: number;
  type: "importee" | "creee";
  titre: string | null;
  contenu: string | null;
  image_url: string | null;
  notes_formateur: string | null;
  notes_presentateur: string | null;
  mesurer_comprehension: boolean;
  module_id: string | null;
  mise_en_page?: unknown;
};

type Drag = {
  mode: "move" | "resize";
  handle: string;
  id: string;
  sx: number;
  sy: number;
  orig: LayoutElement;
  before: SlideLayout;
  moved: boolean;
};

const HANDLES = ["nw", "n", "ne", "e", "se", "s", "sw", "w"] as const;
const handlePos: Record<string, string> = {
  nw: "left-0 top-0 cursor-nwse-resize",
  n: "left-1/2 top-0 cursor-ns-resize",
  ne: "left-full top-0 cursor-nesw-resize",
  e: "left-full top-1/2 cursor-ew-resize",
  se: "left-full top-full cursor-nwse-resize",
  s: "left-1/2 top-full cursor-ns-resize",
  sw: "left-0 top-full cursor-nesw-resize",
  w: "left-0 top-1/2 cursor-ew-resize",
};

/** Horodatage (hors rendu) pour regrouper les modifications rapides dans l'historique */
const clock = () => Date.now();
const r1 = (n: number) => Math.round(n * 10) / 10;
const isTyping = (t: EventTarget | null) =>
  t instanceof HTMLElement && !!t.closest("input, textarea, select, [contenteditable='true']");

/**
 * Éditeur de diapo façon PowerPoint : zones de texte, images et formes positionnées
 * librement, dispositions, thèmes, annuler/rétablir et raccourcis clavier.
 */
export function SlideEditor({
  formationId,
  diapo,
  index,
  count,
  modules,
  storage,
  onSaved,
  onMove,
  onDuplicate,
  onDelete,
  onDirtyChange,
}: {
  formationId: string;
  diapo: EditorDiapo;
  index: number;
  count: number;
  modules: { id: string; titre: string; ordre: number }[];
  storage: boolean;
  onSaved: () => void;
  onMove: (dir: -1 | 1) => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onDirtyChange: (dirty: boolean) => void;
}) {
  const initial = useMemo(() => parseLayout(diapo.mise_en_page) ?? layoutFromSimple(diapo), [diapo]);
  const [layout, setLayout] = useState<SlideLayout>(initial);
  const [saved, setSaved] = useState(() => JSON.stringify(initial));
  const [notes, setNotes] = useState(diapo.notes_formateur ?? "");
  const [mesurer, setMesurer] = useState(diapo.mesurer_comprehension);
  const [moduleId, setModuleId] = useState(diapo.module_id ?? "");
  const [savedMeta, setSavedMeta] = useState(() => JSON.stringify([diapo.notes_formateur ?? "", diapo.mesurer_comprehension, diapo.module_id ?? ""]));
  const [selected, setSelected] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [guides, setGuides] = useState<{ v: number | null; h: number | null }>({ v: null, h: null });
  const [hist, setHist] = useState({ p: 0, f: 0 });
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState("");

  const layoutRef = useRef(layout);
  const past = useRef<SlideLayout[]>([]);
  const future = useRef<SlideLayout[]>([]);
  const lastMerge = useRef<{ key: string; t: number } | null>(null);
  const drag = useRef<Drag | null>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const clipboard = useRef<LayoutElement | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const fileTarget = useRef<"nouvelle" | "remplacer" | "fond">("nouvelle");

  const layoutDirty = JSON.stringify(layout) !== saved;
  const metaDirty = JSON.stringify([notes, mesurer, moduleId]) !== savedMeta;
  const dirty = layoutDirty || metaDirty;
  const sel = layout.elements.find((e) => e.id === selected) ?? null;
  const theme: Theme = THEMES.find((t) => t.fond.toLowerCase() === layout.fond.couleur.toLowerCase()) ?? THEMES[0];

  useEffect(() => onDirtyChange(dirty), [dirty, onDirtyChange]);
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  // ---- Historique -----------------------------------------------------------
  /** Applique une modification ; `mergeKey` regroupe les changements rapides (curseur, couleur) */
  function commit(fn: (l: SlideLayout) => SlideLayout, mergeKey?: string) {
    const prev = layoutRef.current;
    const next = fn(prev);
    if (next === prev) return;
    const now = clock();
    const merge = mergeKey && lastMerge.current?.key === mergeKey && now - lastMerge.current.t < 800;
    if (!merge) {
      past.current.push(prev);
      if (past.current.length > 100) past.current.shift();
    }
    lastMerge.current = mergeKey ? { key: mergeKey, t: now } : null;
    future.current = [];
    layoutRef.current = next;
    setLayout(next);
    setHist({ p: past.current.length, f: 0 });
  }
  function live(next: SlideLayout) {
    layoutRef.current = next;
    setLayout(next);
  }
  function undo() {
    const prev = past.current.pop();
    if (!prev) return;
    future.current.push(layoutRef.current);
    live(prev);
    setHist({ p: past.current.length, f: future.current.length });
  }
  function redo() {
    const next = future.current.pop();
    if (!next) return;
    past.current.push(layoutRef.current);
    live(next);
    setHist({ p: past.current.length, f: future.current.length });
  }

  const mapEl = (l: SlideLayout, id: string, patch: Record<string, unknown>): SlideLayout => ({
    ...l,
    elements: l.elements.map((e) => (e.id === id ? ({ ...e, ...patch } as LayoutElement) : e)),
  });
  const updateSel = (patch: Record<string, unknown>, mergeKey?: string) =>
    sel && commit((l) => mapEl(l, sel.id, patch), mergeKey ? `${sel.id}:${mergeKey}` : undefined);

  function addElement(e: LayoutElement) {
    commit((l) => ({ ...l, elements: [...l.elements, e] }));
    setSelected(e.id);
  }
  function removeSel() {
    if (!sel) return;
    commit((l) => ({ ...l, elements: l.elements.filter((e) => e.id !== sel.id) }));
    setSelected(null);
    setEditing(null);
  }
  function duplicateEl(e: LayoutElement | null) {
    if (!e) return;
    const copy = { ...e, id: newId(), x: r1(Math.min(e.x + 3, 100 - Math.min(e.w, 100))), y: r1(Math.min(e.y + 3, 100 - Math.min(e.h, 100))) } as LayoutElement;
    addElement(copy);
  }
  function reorder(to: "front" | "back" | "up" | "down") {
    if (!sel) return;
    commit((l) => {
      const els = [...l.elements];
      const i = els.findIndex((e) => e.id === sel.id);
      const [el] = els.splice(i, 1);
      const j = to === "front" ? els.length : to === "back" ? 0 : to === "up" ? Math.min(els.length, i + 1) : Math.max(0, i - 1);
      els.splice(j, 0, el);
      return { ...l, elements: els };
    });
  }
  function alignSel(a: "gauche" | "centre" | "droite" | "haut" | "milieu" | "bas") {
    if (!sel) return;
    const p: Record<string, number> = {};
    if (a === "gauche") p.x = 0;
    if (a === "centre") p.x = r1(50 - sel.w / 2);
    if (a === "droite") p.x = r1(100 - sel.w);
    if (a === "haut") p.y = 0;
    if (a === "milieu") p.y = r1(50 - sel.h / 2);
    if (a === "bas") p.y = r1(100 - sel.h);
    updateSel(p);
  }

  // ---- Souris : déplacer / redimensionner -----------------------------------
  function startDrag(ev: React.PointerEvent, el: LayoutElement, mode: Drag["mode"], handle = "") {
    if (ev.button !== 0 || editing === el.id) return;
    ev.stopPropagation();
    ev.preventDefault();
    setSelected(el.id);
    setEditing(null);
    drag.current = { mode, handle, id: el.id, sx: ev.clientX, sy: ev.clientY, orig: el, before: layoutRef.current, moved: false };
  }

  useEffect(() => {
    const SNAP = 1.2;
    function onMove(ev: PointerEvent) {
      const d = drag.current;
      const stage = stageRef.current;
      if (!d || !stage) return;
      const rect = stage.getBoundingClientRect();
      const dx = ((ev.clientX - d.sx) / rect.width) * 100;
      const dy = ((ev.clientY - d.sy) / rect.height) * 100;
      if (!d.moved && Math.abs(dx) < 0.3 && Math.abs(dy) < 0.3) return;
      d.moved = true;
      const o = d.orig;
      const p: Record<string, number> = {};
      let gv: number | null = null;
      let gh: number | null = null;

      if (d.mode === "move") {
        let x = o.x + dx;
        let y = o.y + dy;
        if (!ev.altKey) {
          // Aimantation : bords et centre de la diapo
          for (const [target, pos] of [[0, x], [50, x + o.w / 2], [100, x + o.w]] as const) {
            if (Math.abs(pos - target) < SNAP) {
              x += target - pos;
              gv = target;
              break;
            }
          }
          for (const [target, pos] of [[0, y], [50, y + o.h / 2], [100, y + o.h]] as const) {
            if (Math.abs(pos - target) < SNAP) {
              y += target - pos;
              gh = target;
              break;
            }
          }
        }
        p.x = r1(x);
        p.y = r1(y);
      } else {
        const h = d.handle;
        let { x, y, w, h: hh } = o;
        if (h.includes("e")) w = o.w + dx;
        if (h.includes("w")) {
          w = o.w - dx;
          x = o.x + dx;
        }
        if (h.includes("s")) hh = o.h + dy;
        if (h.includes("n")) {
          hh = o.h - dy;
          y = o.y + dy;
        }
        // Maj : conserver les proportions (coins)
        if (ev.shiftKey && h.length === 2 && o.w > 0 && o.h > 0) {
          const ratio = o.h / o.w;
          hh = w * ratio;
          if (h.includes("n")) y = o.y + o.h - hh;
        }
        const min = o.type === "forme" && o.forme === "ligne" ? 0.3 : 2;
        p.w = r1(Math.max(2, w));
        p.h = r1(Math.max(min, hh));
        p.x = r1(h.includes("w") ? Math.min(x, o.x + o.w - 2) : x);
        p.y = r1(h.includes("n") ? Math.min(y, o.y + o.h - min) : y);
      }
      setGuides({ v: gv, h: gh });
      live(mapEl(layoutRef.current, d.id, p));
    }
    function onUp() {
      const d = drag.current;
      drag.current = null;
      setGuides({ v: null, h: null });
      if (d?.moved) {
        past.current.push(d.before);
        future.current = [];
        lastMerge.current = null;
        setHist({ p: past.current.length, f: 0 });
      }
    }
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
  }, []);

  // ---- Images ----------------------------------------------------------------
  async function pickImage(target: typeof fileTarget.current) {
    fileTarget.current = target;
    if (storage) {
      fileRef.current?.click();
      return;
    }
    const url = prompt("Adresse de l'image (https://…) :");
    if (url) placeImage(url.trim());
  }
  function placeImage(url: string) {
    if (!/^(https:\/\/|\/images\/)/.test(url)) {
      setMsg({ ok: false, text: "L'adresse de l'image doit commencer par https://" });
      return;
    }
    if (fileTarget.current === "fond") commit((l) => ({ ...l, fond: { ...l.fond, image: url } }));
    else if (fileTarget.current === "remplacer" && sel?.type === "image") updateSel({ src: url });
    else addElement(imageEl(url));
  }
  async function onFile(file: File) {
    setBusy("Envoi de l'image…");
    setMsg(null);
    try {
      placeImage(await uploadSlideImage(formationId, file));
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : "Envoi impossible" });
    } finally {
      setBusy("");
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  // ---- Enregistrement --------------------------------------------------------
  async function save() {
    setBusy("Enregistrement…");
    setMsg(null);
    try {
      const body: Record<string, unknown> = { notes_formateur: notes, mesurer_comprehension: mesurer, module_id: moduleId || null };
      if (layoutDirty || !diapo.mise_en_page) body.mise_en_page = layoutRef.current;
      await api(`/api/diapos/${diapo.id}`, body, "PATCH");
      setSaved(JSON.stringify(layoutRef.current));
      setSavedMeta(JSON.stringify([notes, mesurer, moduleId]));
      setMsg({ ok: true, text: "Diapo enregistrée." });
      onSaved();
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : "Enregistrement impossible" });
    } finally {
      setBusy("");
    }
  }
  async function resetAuto() {
    if (!confirm("Revenir à la mise en page automatique ? La mise en forme libre de cette diapo sera perdue (le texte est conservé).")) return;
    await api(`/api/diapos/${diapo.id}`, { mise_en_page: null }, "PATCH");
    onSaved();
  }
  function applyDisposition(id: DispositionId) {
    const hasContent = layoutRef.current.elements.length > 0;
    if (hasContent && !confirm("Appliquer cette disposition ? Les éléments actuels sont remplacés ; le texte est repris.")) return;
    const t = extractText(layoutRef.current);
    const { intro, points } = parseContenuText(t.contenu);
    commit(() => disposition(id, { titre: t.titre ?? "", intro, points, image: t.image }, theme));
    setSelected(null);
  }

  // ---- Clavier ---------------------------------------------------------------
  useEffect(() => {
    function onKey(ev: KeyboardEvent) {
      const mod = ev.ctrlKey || ev.metaKey;
      if (mod && ev.key.toLowerCase() === "s") {
        ev.preventDefault();
        if (dirty) save();
        return;
      }
      if (isTyping(ev.target)) return;
      const k = ev.key.toLowerCase();
      if (mod && k === "z" && !ev.shiftKey) return (ev.preventDefault(), undo());
      if (mod && (k === "y" || (k === "z" && ev.shiftKey))) return (ev.preventDefault(), redo());
      if (!sel) return;
      if (ev.key === "Delete" || ev.key === "Backspace") return (ev.preventDefault(), removeSel());
      if (mod && k === "d") return (ev.preventDefault(), duplicateEl(sel));
      if (mod && k === "c") return void (clipboard.current = sel);
      if (ev.key === "Escape") return (setSelected(null), setEditing(null));
      if (ev.key === "Enter" && sel.type === "texte") return (ev.preventDefault(), setEditing(sel.id));
      const step = ev.shiftKey ? 5 : 0.5;
      const arrows: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
      if (arrows[ev.key]) {
        ev.preventDefault();
        const [ax, ay] = arrows[ev.key];
        updateSel({ x: r1(sel.x + ax), y: r1(sel.y + ay) }, "nudge");
      }
    }
    function onPaste(ev: KeyboardEvent) {
      if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === "v" && clipboard.current && !isTyping(ev.target)) {
        ev.preventDefault();
        duplicateEl(clipboard.current);
      }
    }
    window.addEventListener("keydown", onKey);
    window.addEventListener("keydown", onPaste);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("keydown", onPaste);
    };
  });

  const shown = editing ? { ...layout, elements: layout.elements.map((e) => (e.id === editing ? { ...e, opacite: 0 } : e)) } : layout;

  // ---- Rendu -------------------------------------------------------------------
  return (
    <section className="card p-4">
      {/* En-tête : diapo, ordre, duplication, suppression */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">
          Diapo {index + 1}
          {!diapo.mise_en_page && <span className="ml-2 text-sm font-normal text-muted">(mise en page automatique)</span>}
        </h2>
        <div className="flex flex-wrap gap-1.5">
          <button className="btn btn-ghost px-2.5 py-2" disabled={index === 0} onClick={() => onMove(-1)} title="Monter la diapo" aria-label="Monter la diapo">
            <IconChevronLeft size={16} />
          </button>
          <button className="btn btn-ghost px-2.5 py-2" disabled={index === count - 1} onClick={() => onMove(1)} title="Descendre la diapo" aria-label="Descendre la diapo">
            <IconChevronRight size={16} />
          </button>
          <button className="btn btn-ghost px-3 py-2 text-sm" onClick={onDuplicate} title="Dupliquer la diapo">
            <IconCopy size={16} /> Dupliquer
          </button>
          <button className="btn btn-danger px-2.5 py-2" onClick={onDelete} title="Supprimer la diapo" aria-label="Supprimer la diapo">
            <IconTrash size={16} />
          </button>
        </div>
      </div>

      {/* Ruban */}
      <div className="mt-3 flex flex-wrap items-center gap-1 rounded-xl bg-canvas p-1.5" role="toolbar" aria-label="Outils de la diapo">
        <ToolBtn label="Annuler (Ctrl+Z)" disabled={!hist.p} onClick={undo}>
          <IconUndo size={18} />
        </ToolBtn>
        <ToolBtn label="Rétablir (Ctrl+Y)" disabled={!hist.f} onClick={redo}>
          <IconRedo size={18} />
        </ToolBtn>
        <Sep />
        <ToolBtn label="Zone de texte" onClick={() => addElement(textEl({ x: 15, y: 40, w: 70, h: 14, texte: "Votre texte", taille: 2.8 }, theme))}>
          <IconType size={18} /> <span className="hidden sm:inline">Texte</span>
        </ToolBtn>
        <ToolBtn label="Image" disabled={!!busy} onClick={() => pickImage("nouvelle")}>
          <IconImage size={18} /> <span className="hidden sm:inline">Image</span>
        </ToolBtn>
        <ToolBtn label="Rectangle" onClick={() => addElement(shapeEl("rectangle", theme))}>
          <IconSquare size={18} />
        </ToolBtn>
        <ToolBtn label="Rectangle arrondi" onClick={() => addElement(shapeEl("arrondi", theme))}>
          <IconRounded size={18} />
        </ToolBtn>
        <ToolBtn label="Cercle" onClick={() => addElement(shapeEl("ellipse", theme, { w: 20, h: 32 }))}>
          <IconCircle size={18} />
        </ToolBtn>
        <ToolBtn label="Ligne" onClick={() => addElement(shapeEl("ligne", theme))}>
          <IconLine size={18} />
        </ToolBtn>
        <Sep />
        <label className="flex items-center gap-1 rounded-lg px-2 py-1.5 text-sm hover:bg-white" title="Disposition">
          <IconLayout size={18} />
          <select
            className="bg-transparent text-sm outline-none"
            value=""
            onChange={(e) => e.target.value && applyDisposition(e.target.value as DispositionId)}
            aria-label="Disposition"
          >
            <option value="">Disposition…</option>
            {DISPOSITIONS.map((d) => (
              <option key={d.id} value={d.id}>
                {d.nom}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-1 rounded-lg px-2 py-1.5 text-sm hover:bg-white" title="Thème">
          <IconPalette size={18} />
          <select
            className="bg-transparent text-sm outline-none"
            value=""
            onChange={(e) => {
              const t = THEMES.find((x) => x.nom === e.target.value);
              if (t) commit((l) => applyTheme(l, t));
            }}
            aria-label="Thème"
          >
            <option value="">Thème…</option>
            {THEMES.map((t) => (
              <option key={t.nom} value={t.nom}>
                {t.nom}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-sm hover:bg-white" title="Couleur de fond">
          Fond
          <input
            type="color"
            className="h-6 w-8 cursor-pointer rounded border border-line"
            value={layout.fond.couleur}
            onChange={(e) => commit((l) => ({ ...l, fond: { ...l.fond, couleur: e.target.value.toUpperCase() } }), "fond")}
          />
        </label>
        <ToolBtn label="Image de fond" disabled={!!busy} onClick={() => pickImage("fond")}>
          <span className="text-sm">Image de fond</span>
        </ToolBtn>
        {layout.fond.image && (
          <ToolBtn label="Retirer l'image de fond" onClick={() => commit((l) => ({ ...l, fond: { ...l.fond, image: null } }))}>
            <span className="text-sm text-bad">× fond</span>
          </ToolBtn>
        )}
        <div className="ml-auto flex items-center gap-2">
          {dirty && <span className="text-xs text-amber-700">Modifications non enregistrées</span>}
          <button className="btn btn-primary px-4 py-2 text-sm" disabled={!dirty || !!busy} onClick={save} title="Enregistrer (Ctrl+S)">
            Enregistrer
          </button>
        </div>
      </div>
      <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])} />
      {(busy || msg) && (
        <p className={`mt-2 text-sm ${busy ? "animate-pulse text-brand-700" : msg?.ok ? "text-ok" : "text-bad"}`}>{busy || msg?.text}</p>
      )}

      <div className="mt-3 grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_300px]">
        {/* Zone de travail */}
        <div>
          <div ref={stageRef} className="relative select-none">
            <LayoutView layout={shown} className="ring-1 ring-line" />
            <div
              className="@container absolute inset-0"
              onPointerDown={(e) => {
                if (e.target === e.currentTarget) {
                  setSelected(null);
                  setEditing(null);
                }
              }}
            >
              {layout.elements.map((el) => {
                const isSel = el.id === selected;
                return (
                  <div
                    key={el.id}
                    style={{ ...boxStyle(el), opacity: 1 }}
                    className={`touch-none ${isSel ? "outline-2 outline-brand-500" : "outline-1 outline-transparent hover:outline-brand-300"} outline ${editing === el.id ? "" : "cursor-move"}`}
                    onPointerDown={(e) => startDrag(e, el, "move")}
                    onDoubleClick={() => el.type === "texte" && setEditing(el.id)}
                  >
                    {editing === el.id && el.type === "texte" && (
                      <textarea
                        autoFocus
                        defaultValue={el.texte}
                        aria-label="Texte"
                        className="absolute inset-0 h-full w-full resize-none outline-none"
                        style={{ ...textStyle(el), display: "block", background: el.fond ?? "rgba(255,255,255,0.85)" }}
                        onPointerDown={(e) => e.stopPropagation()}
                        onKeyDown={(e) => {
                          if (e.key === "Escape") (e.target as HTMLTextAreaElement).blur();
                        }}
                        onBlur={(e) => {
                          const v = e.target.value;
                          if (v !== el.texte) commit((l) => mapEl(l, el.id, { texte: v }));
                          setEditing(null);
                        }}
                      />
                    )}
                    {isSel &&
                      editing !== el.id &&
                      HANDLES.map((h) => (
                        <span
                          key={h}
                          className={`absolute z-10 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-sm border-2 border-brand-500 bg-white ${handlePos[h]}`}
                          onPointerDown={(e) => startDrag(e, el, "resize", h)}
                        />
                      ))}
                  </div>
                );
              })}
              {guides.v !== null && <span className="pointer-events-none absolute inset-y-0 w-px bg-pink-500" style={{ left: `${guides.v}%` }} />}
              {guides.h !== null && <span className="pointer-events-none absolute inset-x-0 h-px bg-pink-500" style={{ top: `${guides.h}%` }} />}
            </div>
          </div>
          <p className="mt-2 text-xs text-muted">
            Double-clic sur un texte pour l&apos;écrire · glisser pour déplacer (Alt : sans aimantation) · poignées pour redimensionner (Maj : garder les
            proportions) · flèches pour ajuster · Ctrl+D dupliquer · Suppr effacer · Ctrl+Z / Ctrl+Y · Ctrl+S enregistrer
          </p>

          {/* Notes et réglages de la diapo */}
          <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div>
              <label className="label" htmlFor="d-notes">
                Mes notes (visibles par moi seul pendant la session)
              </label>
              <textarea id="d-notes" className="input bg-note" rows={4} value={notes} onChange={(e) => setNotes(e.target.value)} />
              {diapo.notes_presentateur && (
                <p className="mt-2 rounded-lg bg-canvas p-3 text-sm whitespace-pre-line">
                  <span className="font-semibold">Notes du PowerPoint : </span>
                  {diapo.notes_presentateur}
                </p>
              )}
            </div>
            <div className="space-y-3">
              {modules.length > 0 && (
                <div>
                  <label className="label" htmlFor="d-module">
                    Module
                  </label>
                  <select id="d-module" className="input" value={moduleId} onChange={(e) => setModuleId(e.target.value)}>
                    <option value="">—</option>
                    {modules.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.ordre}. {m.titre}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={mesurer} onChange={(e) => setMesurer(e.target.checked)} />
                Demander la compréhension aux participants sur cette diapo
              </label>
              {!!diapo.mise_en_page && (
                <button className="text-sm text-muted underline hover:text-ink" onClick={resetAuto}>
                  Revenir à la mise en page automatique
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Panneau de mise en forme */}
        <aside className="space-y-4 rounded-xl border border-line p-3 text-sm">
          {!sel ? (
            <p className="text-muted">Sélectionnez un élément de la diapo pour le mettre en forme, ou ajoutez-en un avec le ruban.</p>
          ) : (
            <>
              <p className="font-semibold">
                {sel.type === "texte" ? "Zone de texte" : sel.type === "image" ? "Image" : "Forme"}
              </p>

              {sel.type === "texte" && (
                <Group title="Texte">
                  <textarea
                    className="input text-sm"
                    rows={3}
                    value={sel.texte}
                    onChange={(e) => updateSel({ texte: e.target.value }, "texte")}
                    aria-label="Contenu du texte"
                  />
                  <div className="grid grid-cols-[1fr_80px] gap-2">
                    <select className="input py-1.5 text-sm" value={sel.police} onChange={(e) => updateSel({ police: e.target.value })} aria-label="Police">
                      {FONTS.map((f) => (
                        <option key={f} value={f} style={{ fontFamily: f }}>
                          {f}
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      className="input py-1.5 text-sm"
                      min={5}
                      max={140}
                      value={Math.round(sel.taille * 7.2)}
                      onChange={(e) => updateSel({ taille: Math.max(0.6, Math.min(20, Number(e.target.value) / 7.2)) }, "taille")}
                      aria-label="Taille (pt)"
                      title="Taille (pt)"
                    />
                  </div>
                  <div className="flex flex-wrap gap-1">
                    <Toggle on={sel.gras} label="Gras" onClick={() => updateSel({ gras: !sel.gras })}>
                      <b>G</b>
                    </Toggle>
                    <Toggle on={sel.italique} label="Italique" onClick={() => updateSel({ italique: !sel.italique })}>
                      <i>I</i>
                    </Toggle>
                    <Toggle on={sel.souligne} label="Souligné" onClick={() => updateSel({ souligne: !sel.souligne })}>
                      <u>S</u>
                    </Toggle>
                    <input
                      type="color"
                      className="h-8 w-9 cursor-pointer rounded border border-line"
                      value={sel.couleur}
                      onChange={(e) => updateSel({ couleur: e.target.value.toUpperCase() }, "couleur")}
                      title="Couleur du texte"
                      aria-label="Couleur du texte"
                    />
                  </div>
                  <Seg
                    label="Alignement"
                    value={sel.aligne}
                    options={[["gauche", "Gauche"], ["centre", "Centre"], ["droite", "Droite"]]}
                    onChange={(v) => updateSel({ aligne: v })}
                  />
                  <Seg
                    label="Vertical"
                    value={sel.vertical}
                    options={[["haut", "Haut"], ["milieu", "Milieu"], ["bas", "Bas"]]}
                    onChange={(v) => updateSel({ vertical: v })}
                  />
                  <Seg
                    label="Liste"
                    value={sel.liste}
                    options={[["aucune", "Aucune"], ["puces", "• Puces"], ["numeros", "1. Numéros"]]}
                    onChange={(v) => updateSel({ liste: v })}
                  />
                  <Range label="Interligne" min={0.8} max={3} step={0.05} value={sel.interligne} onChange={(v) => updateSel({ interligne: v }, "interligne")} />
                  <div className="flex items-center justify-between">
                    <label className="flex items-center gap-2">
                      <input type="checkbox" checked={!!sel.fond} onChange={(e) => updateSel({ fond: e.target.checked ? "#FFFFFF" : null })} />
                      Fond du texte
                    </label>
                    {sel.fond && (
                      <input
                        type="color"
                        className="h-7 w-9 cursor-pointer rounded border border-line"
                        value={sel.fond}
                        onChange={(e) => updateSel({ fond: e.target.value.toUpperCase() }, "fondtexte")}
                        aria-label="Couleur du fond du texte"
                      />
                    )}
                  </div>
                  <label className="flex items-center gap-2">
                    <input type="checkbox" checked={sel.role === "titre"} onChange={(e) => updateSel({ role: e.target.checked ? "titre" : "corps" })} />
                    Titre de la diapo
                  </label>
                </Group>
              )}

              {sel.type === "forme" && (
                <Group title="Forme">
                  <select className="input py-1.5 text-sm" value={sel.forme} onChange={(e) => updateSel({ forme: e.target.value })} aria-label="Type de forme">
                    <option value="rectangle">Rectangle</option>
                    <option value="arrondi">Rectangle arrondi</option>
                    <option value="ellipse">Cercle / ellipse</option>
                    <option value="ligne">Ligne</option>
                  </select>
                  <ColorOpt
                    label="Remplissage"
                    value={sel.remplissage}
                    onChange={(v, merge) => updateSel({ remplissage: v }, merge ? "remplissage" : undefined)}
                  />
                  <ColorOpt label="Contour" value={sel.contour} onChange={(v, merge) => updateSel({ contour: v, epaisseur: v && !sel.epaisseur ? 1 : sel.epaisseur }, merge ? "contour" : undefined)} />
                  {sel.contour && (
                    <Range label="Épaisseur du contour" min={0.2} max={5} step={0.1} value={sel.epaisseur} onChange={(v) => updateSel({ epaisseur: v }, "epaisseur")} />
                  )}
                </Group>
              )}

              {sel.type === "image" && (
                <Group title="Image">
                  <button className="btn btn-ghost w-full text-sm" disabled={!!busy} onClick={() => pickImage("remplacer")}>
                    <IconImage size={16} /> Remplacer l&apos;image
                  </button>
                  <Seg
                    label="Ajustement"
                    value={sel.ajustement}
                    options={[["couvrir", "Remplir le cadre"], ["contenir", "Image entière"]]}
                    onChange={(v) => updateSel({ ajustement: v })}
                  />
                  <Range label="Coins arrondis" min={0} max={50} step={1} value={sel.arrondi} onChange={(v) => updateSel({ arrondi: v }, "arrondi")} />
                </Group>
              )}

              <Group title="Position et taille (% de la diapo)">
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      ["x", "Gauche"],
                      ["y", "Haut"],
                      ["w", "Largeur"],
                      ["h", "Hauteur"],
                    ] as const
                  ).map(([k, l]) => (
                    <label key={k} className="flex items-center gap-1.5">
                      <span className="w-14 text-xs text-muted">{l}</span>
                      <input
                        type="number"
                        step={0.5}
                        className="input px-2 py-1 text-sm"
                        value={sel[k]}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          if (Number.isFinite(v)) updateSel({ [k]: k === "w" || k === "h" ? Math.max(k === "h" ? 0.3 : 2, v) : v }, `pos-${k}`);
                        }}
                      />
                    </label>
                  ))}
                </div>
                <Range label="Rotation (°)" min={-180} max={180} step={1} value={sel.rot} onChange={(v) => updateSel({ rot: v }, "rot")} />
                <Range label="Opacité" min={0.05} max={1} step={0.05} value={sel.opacite} onChange={(v) => updateSel({ opacite: v }, "opacite")} />
              </Group>

              <Group title="Aligner sur la diapo">
                <div className="grid grid-cols-3 gap-1">
                  {(
                    [
                      ["gauche", "⇤ Gauche"],
                      ["centre", "↔ Centre"],
                      ["droite", "⇥ Droite"],
                      ["haut", "⤒ Haut"],
                      ["milieu", "↕ Milieu"],
                      ["bas", "⤓ Bas"],
                    ] as const
                  ).map(([a, l]) => (
                    <button key={a} className="rounded-lg bg-canvas px-1 py-1.5 text-xs hover:bg-brand-50" onClick={() => alignSel(a)}>
                      {l}
                    </button>
                  ))}
                </div>
              </Group>

              <Group title="Organiser">
                <div className="grid grid-cols-2 gap-1">
                  <button className="flex items-center gap-1 rounded-lg bg-canvas px-2 py-1.5 text-xs hover:bg-brand-50" onClick={() => reorder("front")}>
                    <IconFront size={14} /> Premier plan
                  </button>
                  <button className="flex items-center gap-1 rounded-lg bg-canvas px-2 py-1.5 text-xs hover:bg-brand-50" onClick={() => reorder("back")}>
                    <IconBack size={14} /> Arrière-plan
                  </button>
                  <button className="rounded-lg bg-canvas px-2 py-1.5 text-xs hover:bg-brand-50" onClick={() => reorder("up")}>
                    Avancer
                  </button>
                  <button className="rounded-lg bg-canvas px-2 py-1.5 text-xs hover:bg-brand-50" onClick={() => reorder("down")}>
                    Reculer
                  </button>
                </div>
                <div className="flex gap-2">
                  <button className="btn btn-ghost flex-1 py-1.5 text-xs" onClick={() => duplicateEl(sel)}>
                    <IconCopy size={14} /> Dupliquer
                  </button>
                  <button className="btn btn-danger flex-1 py-1.5 text-xs" onClick={removeSel}>
                    <IconTrash size={14} /> Supprimer
                  </button>
                </div>
              </Group>
            </>
          )}
        </aside>
      </div>
    </section>
  );
}

// ---- Petits composants du panneau ----------------------------------------------
function ToolBtn({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: React.ReactNode }) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="flex items-center gap-1 rounded-lg px-2 py-1.5 text-sm hover:bg-white disabled:opacity-40"
    >
      {children}
    </button>
  );
}
const Sep = () => <span className="mx-1 h-6 w-px bg-line" aria-hidden="true" />;

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="space-y-2 border-t border-line pt-3 first:border-0 first:pt-0">
      <p className="text-xs font-semibold tracking-wide text-muted uppercase">{title}</p>
      {children}
    </div>
  );
}

function Toggle({ on, label, onClick, children }: { on: boolean; label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={on}
      onClick={onClick}
      className={`h-8 w-8 rounded-lg ${on ? "bg-brand-500 text-white" : "bg-canvas hover:bg-brand-50"}`}
    >
      {children}
    </button>
  );
}

function Seg<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: readonly (readonly [T, string])[]; onChange: (v: T) => void }) {
  return (
    <div>
      <p className="mb-1 text-xs text-muted">{label}</p>
      <div className="flex rounded-lg bg-canvas p-0.5" role="radiogroup" aria-label={label}>
        {options.map(([v, l]) => (
          <button
            key={v}
            type="button"
            role="radio"
            aria-checked={value === v}
            onClick={() => onChange(v)}
            className={`flex-1 rounded-md px-1 py-1 text-xs ${value === v ? "bg-white font-semibold shadow-sm" : ""}`}
          >
            {l}
          </button>
        ))}
      </div>
    </div>
  );
}

function Range({ label, min, max, step, value, onChange }: { label: string; min: number; max: number; step: number; value: number; onChange: (v: number) => void }) {
  return (
    <label className="block">
      <span className="flex justify-between text-xs text-muted">
        {label} <span>{Number.isInteger(step) ? value : value.toFixed(2)}</span>
      </span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="w-full accent-brand-500" />
    </label>
  );
}

function ColorOpt({ label, value, onChange }: { label: string; value: string | null; onChange: (v: string | null, merge: boolean) => void }) {
  return (
    <div className="flex items-center justify-between">
      <label className="flex items-center gap-2">
        <input type="checkbox" checked={!!value} onChange={(e) => onChange(e.target.checked ? "#5F62EE" : null, false)} />
        {label}
      </label>
      {value && (
        <input
          type="color"
          className="h-7 w-9 cursor-pointer rounded border border-line"
          value={value}
          onChange={(e) => onChange(e.target.value.toUpperCase(), true)}
          aria-label={`Couleur : ${label}`}
        />
      )}
    </div>
  );
}
