import { z } from "zod";

/**
 * Mise en page libre d'une diapo (éditeur façon PowerPoint).
 * Positions et tailles en % de la diapo (format 16:10), taille de texte en % de la
 * largeur de la diapo : la même mise en page s'affiche à l'identique en vignette,
 * sur téléphone, en projection et à l'export PowerPoint.
 */
const color = z.string().regex(/^#[0-9a-fA-F]{6}$/);
const pct = z.number().min(-50).max(150);
const size = z.number().min(0.5).max(150);
const url = z
  .string()
  .max(2000)
  .refine((u) => /^(https:\/\/|\/images\/)/.test(u), "URL d'image non autorisée");

export const FONTS = ["Inter", "Arial", "Georgia", "Verdana", "Trebuchet MS", "Courier New"] as const;

const base = {
  id: z.string().min(1).max(40),
  x: pct,
  y: pct,
  w: size,
  h: size,
  rot: z.number().min(-360).max(360).default(0),
  opacite: z.number().min(0).max(1).default(1),
};

export const TextEl = z.object({
  ...base,
  type: z.literal("texte"),
  role: z.enum(["titre", "corps"]).default("corps"),
  texte: z.string().max(3000),
  taille: z.number().min(0.6).max(20), // % de la largeur de la diapo
  police: z.enum(FONTS).default("Inter"),
  couleur: color,
  gras: z.boolean().default(false),
  italique: z.boolean().default(false),
  souligne: z.boolean().default(false),
  aligne: z.enum(["gauche", "centre", "droite"]).default("gauche"),
  vertical: z.enum(["haut", "milieu", "bas"]).default("haut"),
  liste: z.enum(["aucune", "puces", "numeros"]).default("aucune"),
  interligne: z.number().min(0.8).max(3).default(1.25),
  fond: color.nullable().default(null),
});

export const ShapeEl = z.object({
  ...base,
  type: z.literal("forme"),
  forme: z.enum(["rectangle", "arrondi", "ellipse", "ligne"]),
  remplissage: color.nullable(),
  contour: color.nullable(),
  epaisseur: z.number().min(0).max(5).default(0), // % de la largeur
});

export const ImageEl = z.object({
  ...base,
  type: z.literal("image"),
  src: url,
  ajustement: z.enum(["couvrir", "contenir"]).default("couvrir"),
  arrondi: z.number().min(0).max(50).default(0),
});

export const Element = z.discriminatedUnion("type", [TextEl, ShapeEl, ImageEl]);
export const Layout = z.object({
  version: z.literal(1),
  fond: z.object({ couleur: color, image: url.nullable().default(null) }),
  elements: z.array(Element).max(80),
});

export type TextElement = z.infer<typeof TextEl>;
export type ShapeElement = z.infer<typeof ShapeEl>;
export type ImageElement = z.infer<typeof ImageEl>;
export type LayoutElement = z.infer<typeof Element>;
export type SlideLayout = z.infer<typeof Layout>;

export function parseLayout(v: unknown): SlideLayout | null {
  const r = Layout.safeParse(v);
  return r.success ? r.data : null;
}

/** URL affichable par le navigateur (les adresses blob:// du seed ne le sont pas) */
export function displayableUrl(url?: string | null) {
  return url && /^(https?:\/\/|\/)/i.test(url) ? url : null;
}

export const newId = () => Math.random().toString(36).slice(2, 10);

// ---------------------------------------------------------------------------
//  Thèmes
// ---------------------------------------------------------------------------
export const THEMES = [
  { nom: "FormaLive", fond: "#F3F5FB", texte: "#141A33", accent: "#5F62EE", police: "Inter" },
  { nom: "Nuit", fond: "#151D45", texte: "#FFFFFF", accent: "#8187F6", police: "Inter" },
  { nom: "Institutionnel", fond: "#FFFFFF", texte: "#0F2D5C", accent: "#C8102E", police: "Arial" },
  { nom: "Nature", fond: "#F1F8F2", texte: "#1D3B2A", accent: "#22B35E", police: "Trebuchet MS" },
  { nom: "Chaleureux", fond: "#FFF8F0", texte: "#3B2414", accent: "#E07A1F", police: "Georgia" },
  { nom: "Contraste", fond: "#111111", texte: "#FFFFFF", accent: "#F5AE1B", police: "Verdana" },
] as const;
export type Theme = (typeof THEMES)[number];

/** Applique un thème : fond, couleur et police des textes, couleur des formes d'accent */
export function applyTheme(l: SlideLayout, t: Theme): SlideLayout {
  return {
    ...l,
    fond: { ...l.fond, couleur: t.fond },
    elements: l.elements.map((e) => {
      if (e.type === "texte") return { ...e, couleur: e.fond ? e.couleur : t.texte, police: t.police };
      if (e.type === "forme") {
        return {
          ...e,
          remplissage: e.remplissage ? t.accent : null,
          contour: e.contour ? t.accent : null,
        };
      }
      return e;
    }),
  };
}

// ---------------------------------------------------------------------------
//  Éléments par défaut
// ---------------------------------------------------------------------------
export function textEl(p: Partial<TextElement> & Pick<TextElement, "x" | "y" | "w" | "h">, t: Theme = THEMES[0]): TextElement {
  return {
    id: newId(),
    type: "texte",
    role: "corps",
    texte: "",
    taille: 2.4,
    police: t.police,
    couleur: t.texte,
    gras: false,
    italique: false,
    souligne: false,
    aligne: "gauche",
    vertical: "haut",
    liste: "aucune",
    interligne: 1.25,
    fond: null,
    rot: 0,
    opacite: 1,
    ...p,
  };
}

export function shapeEl(forme: ShapeElement["forme"], t: Theme = THEMES[0], p: Partial<ShapeElement> = {}): ShapeElement {
  const ligne = forme === "ligne";
  return {
    id: newId(),
    type: "forme",
    forme,
    x: 35,
    y: ligne ? 50 : 35,
    w: 30,
    h: ligne ? 0.8 : 30,
    remplissage: ligne ? t.accent : t.accent,
    contour: null,
    epaisseur: 0,
    rot: 0,
    opacite: 1,
    ...p,
  };
}

export function imageEl(src: string, p: Partial<ImageElement> = {}): ImageElement {
  return { id: newId(), type: "image", src, x: 55, y: 15, w: 40, h: 70, ajustement: "couvrir", arrondi: 0, rot: 0, opacite: 1, ...p };
}

// ---------------------------------------------------------------------------
//  Dispositions (comme les « dispositions » de PowerPoint)
// ---------------------------------------------------------------------------
export const DISPOSITIONS = [
  { id: "titre", nom: "Diapo de titre" },
  { id: "titre_contenu", nom: "Titre et contenu" },
  { id: "titre_contenu_image", nom: "Titre, contenu et image" },
  { id: "deux_colonnes", nom: "Deux colonnes" },
  { id: "section", nom: "En-tête de section" },
  { id: "image_pleine", nom: "Image pleine page" },
  { id: "titre_seul", nom: "Titre seul" },
  { id: "vide", nom: "Vide" },
] as const;
export type DispositionId = (typeof DISPOSITIONS)[number]["id"];

type Texts = { titre: string; intro: string; points: string[]; image: string | null };

export function disposition(id: DispositionId, txt: Texts, t: Theme = THEMES[0]): SlideLayout {
  const liste = txt.points.length ? "numeros" : "aucune";
  const titre = (p: Partial<TextElement> & Pick<TextElement, "x" | "y" | "w" | "h">) =>
    textEl({ role: "titre", texte: txt.titre, taille: 4.6, gras: true, vertical: "bas", ...p }, t);
  /** Corps de la diapo : phrase d'introduction (paragraphe) puis liste numérotée des points */
  const body = (p: Pick<TextElement, "x" | "y" | "w" | "h">): TextElement[] => {
    if (txt.intro && txt.points.length) {
      const hi = Math.min(14, p.h * 0.25);
      return [
        textEl({ texte: txt.intro, taille: 2.4, x: p.x, y: p.y, w: p.w, h: hi }, t),
        textEl({ texte: txt.points.join("\n"), taille: 2.2, liste, interligne: 1.45, x: p.x, y: p.y + hi + 2, w: p.w, h: p.h - hi - 2 }, t),
      ];
    }
    return [textEl({ texte: txt.intro || txt.points.join("\n"), taille: 2.3, liste, interligne: 1.45, ...p }, t)];
  };
  const accent = (y: number, x = 7) => shapeEl("rectangle", t, { x, y, w: 6, h: 0.8 });
  let elements: LayoutElement[] = [];

  switch (id) {
    case "titre":
      elements = [
        titre({ x: 8, y: 22, w: 84, h: 26, taille: 6, aligne: "centre" }),
        accent(52, 47),
        textEl({ texte: txt.intro || txt.points[0] || "", x: 12, y: 57, w: 76, h: 14, taille: 2.8, aligne: "centre" }, t),
      ];
      break;
    case "titre_contenu":
      elements = [titre({ x: 7, y: 6, w: 86, h: 16 }), accent(24), ...body({ x: 7, y: 29, w: 86, h: 63 })];
      break;
    case "titre_contenu_image":
      elements = [
        titre({ x: 7, y: 10, w: 48, h: 22 }),
        accent(34),
        ...body({ x: 7, y: 39, w: 48, h: 55 }),
        ...(txt.image ? [imageEl(txt.image, { x: 58, y: 0, w: 42, h: 100 })] : [shapeEl("rectangle", t, { x: 58, y: 0, w: 42, h: 100, opacite: 0.15 })]),
      ];
      break;
    case "deux_colonnes": {
      const half = Math.ceil(txt.points.length / 2);
      elements = [
        titre({ x: 7, y: 6, w: 86, h: 16 }),
        accent(24),
        textEl({ texte: [txt.intro, ...txt.points.slice(0, half)].filter(Boolean).join("\n"), x: 7, y: 30, w: 41, h: 62, taille: 2.2, liste, interligne: 1.45 }, t),
        textEl({ texte: txt.points.slice(half).join("\n"), x: 52, y: 30, w: 41, h: 62, taille: 2.2, liste, interligne: 1.45 }, t),
      ];
      break;
    }
    case "section":
      elements = [
        shapeEl("rectangle", t, { x: 0, y: 0, w: 38, h: 100 }),
        titre({ x: 44, y: 30, w: 50, h: 26, taille: 5.4, vertical: "bas" }),
        textEl({ texte: txt.intro, x: 44, y: 59, w: 50, h: 18, taille: 2.4 }, t),
      ];
      break;
    case "image_pleine":
      elements = [
        ...(txt.image ? [imageEl(txt.image, { x: 0, y: 0, w: 100, h: 100 })] : []),
        textEl({ role: "titre", texte: txt.titre, x: 5, y: 78, w: 90, h: 16, taille: 3.6, gras: true, couleur: "#FFFFFF", fond: "#141A33", vertical: "milieu" }, t),
      ];
      break;
    case "titre_seul":
      elements = [titre({ x: 7, y: 6, w: 86, h: 16 }), accent(24)];
      break;
    case "vide":
      elements = [];
      break;
  }
  return { version: 1, fond: { couleur: t.fond, image: null }, elements };
}

// ---------------------------------------------------------------------------
//  Conversions
// ---------------------------------------------------------------------------
export function parseContenuText(contenu?: string | null) {
  const intro: string[] = [];
  const points: string[] = [];
  for (const raw of (contenu ?? "").split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const m = line.match(/^(?:[-•*]|\d+[.)])\s+(.*)$/);
    if (m) points.push(m[1]);
    else if (points.length === 0) intro.push(line);
    else points.push(line);
  }
  return { intro: intro.join(" "), points };
}

/** Transforme une diapo « automatique » en mise en page éditable, au plus proche de son rendu */
export function layoutFromSimple(d: { type?: string; titre?: string | null; contenu?: string | null; image_url?: string | null }): SlideLayout {
  const img = d.image_url && /^(https:\/\/|\/images\/)/.test(d.image_url) ? d.image_url : null;
  if (d.type === "importee" && img) {
    return { version: 1, fond: { couleur: "#FFFFFF", image: null }, elements: [imageEl(img, { x: 0, y: 0, w: 100, h: 100, ajustement: "contenir" })] };
  }
  const { intro, points } = parseContenuText(d.contenu);
  const txt = { titre: d.titre ?? "", intro, points, image: img };
  return disposition(img ? "titre_contenu_image" : points.length || intro ? "titre_contenu" : "titre", txt);
}

/** Texte de la diapo (titre + contenu) tenu à jour pour la recherche, l'IA et les exports */
export function extractText(l: SlideLayout) {
  const texts = l.elements.filter((e): e is TextElement => e.type === "texte" && e.texte.trim() !== "");
  const titleEl = texts.find((e) => e.role === "titre") ?? texts[0];
  const titre = titleEl ? titleEl.texte.split("\n")[0].trim().slice(0, 255) : null;
  const lines: string[] = [];
  for (const e of texts) {
    if (e === titleEl) {
      lines.push(...e.texte.split("\n").slice(1).map((s) => s.trim()).filter(Boolean));
      continue;
    }
    for (const s of e.texte.split("\n").map((x) => x.trim()).filter(Boolean)) {
      lines.push(e.liste === "aucune" ? s : `- ${s}`);
    }
  }
  const firstImage = l.elements.find((e): e is ImageElement => e.type === "image")?.src ?? l.fond.image ?? null;
  return { titre, contenu: lines.join("\n").slice(0, 5000) || null, image: firstImage };
}
