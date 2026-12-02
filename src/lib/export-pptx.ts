"use client";

import { type SlideLayout, displayableUrl, parseContenuText as parseContenu, parseLayout } from "@/lib/layout";

type D = {
  type: string;
  titre: string | null;
  contenu: string | null;
  image_url: string | null;
  notes_formateur: string | null;
  notes_presentateur?: string | null;
  mise_en_page?: unknown;
};

/** Télécharge les diapos d'une formation au format PowerPoint (.pptx), dans le navigateur */
export async function exportPptx(titre: string, diapos: D[]) {
  const PptxGenJS = (await import("pptxgenjs")).default;
  const pptx = new PptxGenJS();
  pptx.layout = "LAYOUT_16x10"; // 10 × 6,25 pouces, comme l'affichage FormaLive
  pptx.title = titre;
  pptx.company = "FormaLive";

  const W = 10;
  const H = 6.25;
  for (const d of diapos) {
    const slide = pptx.addSlide();
    slide.background = { color: "F3F5FB" };
    const img = displayableUrl(d.image_url);
    const src = img ? new URL(img, window.location.origin).toString() : null;
    const layout = d.mise_en_page ? parseLayout(d.mise_en_page) : null;

    if (layout) {
      addLayout(pptx, slide, layout, W, H);
    } else if (d.type === "importee" && src) {
      slide.addImage({ path: src, x: 0, y: 0, w: W, h: H, sizing: { type: "contain", w: W, h: H } });
    } else {
      if (src) slide.addImage({ path: src, x: W * 0.56, y: 0, w: W * 0.44, h: H, sizing: { type: "cover", w: W * 0.44, h: H } });
      const textW = src ? W * 0.5 : W - 1.2;
      const { intro, points } = parseContenu(d.contenu);
      let y = points.length ? 0.9 : 2;
      if (d.titre) {
        slide.addText(d.titre, { x: 0.6, y, w: textW, h: 1.1, fontSize: 30, bold: true, color: "141A33", fontFace: "Calibri", valign: "bottom" });
        y += 1.2;
      }
      if (intro) {
        slide.addText(intro, { x: 0.6, y, w: textW, h: 0.8, fontSize: 16, color: "3B4260", fontFace: "Calibri", valign: "top" });
        y += 0.9;
      }
      if (points.length) {
        slide.addShape(pptx.ShapeType.rect, { x: 0.6, y, w: 0.55, h: 0.05, fill: { color: "5F62EE" }, line: { color: "5F62EE" } });
        y += 0.25;
        slide.addText(
          points.map((p) => ({ text: p, options: { bullet: { type: "number" as const }, breakLine: true } })),
          { x: 0.6, y, w: textW, h: Math.min(H - y - 0.3, 0.5 * points.length + 0.3), fontSize: 15, color: "141A33", fontFace: "Calibri", paraSpaceAfter: 8, valign: "top" },
        );
      }
    }
    const notes = [d.notes_formateur, d.notes_presentateur].filter(Boolean).join("\n\n");
    if (notes) slide.addNotes(notes);
  }
  const fileName = `${titre.replace(/[\\/:*?"<>|]+/g, " ").trim() || "formation"}.pptx`;
  await pptx.writeFile({ fileName });
}

type Pptx = InstanceType<typeof import("pptxgenjs").default>;
type PptxSlide = ReturnType<Pptx["addSlide"]>;

const hex = (c: string) => c.replace("#", "").toUpperCase();
const abs = (u: string) => new URL(u, window.location.origin).toString();
/** Inter n'est pas installée sur tous les postes : Calibri la remplace dans PowerPoint */
const face = (f: string) => (f === "Inter" ? "Calibri" : f);

/** Reproduit une mise en page de l'éditeur : chaque élément au même endroit, à la même taille */
function addLayout(pptx: Pptx, slide: PptxSlide, l: SlideLayout, W: number, H: number) {
  slide.background = l.fond.image ? { path: abs(l.fond.image) } : { color: hex(l.fond.couleur) };
  for (const e of l.elements) {
    const box = { x: (e.x / 100) * W, y: (e.y / 100) * H, w: (e.w / 100) * W, h: (e.h / 100) * H, rotate: e.rot || undefined };
    const transparency = Math.round((1 - e.opacite) * 100) || undefined;
    if (e.type === "texte") {
      // Taille en % de la largeur ; la diapo fait 10 pouces = 720 pt
      const base = {
        ...box,
        fontSize: Math.round(e.taille * 7.2 * 10) / 10,
        fontFace: face(e.police),
        color: hex(e.couleur),
        bold: e.gras,
        italic: e.italique,
        underline: e.souligne ? { style: "sng" as const } : undefined,
        align: e.aligne === "centre" ? ("center" as const) : e.aligne === "droite" ? ("right" as const) : ("left" as const),
        valign: e.vertical === "milieu" ? ("middle" as const) : e.vertical === "bas" ? ("bottom" as const) : ("top" as const),
        lineSpacingMultiple: e.interligne,
        fill: e.fond ? { color: hex(e.fond) } : undefined,
        transparency,
        margin: e.fond ? 6 : 0,
        fit: "shrink" as const,
      };
      if (e.liste === "aucune") {
        slide.addText(e.texte, base);
      } else {
        const lines = e.texte.split("\n").filter((x) => x.trim());
        slide.addText(
          lines.map((t) => ({ text: t, options: { bullet: e.liste === "numeros" ? { type: "number" as const } : true, breakLine: true } })),
          base,
        );
      }
    } else if (e.type === "forme") {
      if (e.forme === "ligne") {
        const color = hex(e.remplissage ?? e.contour ?? "#141A33");
        slide.addShape(pptx.ShapeType.line, {
          x: box.x, y: box.y + box.h / 2, w: box.w, h: 0, rotate: box.rotate,
          line: { color, width: Math.max(1, box.h * 72), transparency },
        });
      } else {
        const type = e.forme === "ellipse" ? pptx.ShapeType.ellipse : e.forme === "arrondi" ? pptx.ShapeType.roundRect : pptx.ShapeType.rect;
        slide.addShape(type, {
          ...box,
          fill: e.remplissage ? { color: hex(e.remplissage), transparency } : { color: "FFFFFF", transparency: 100 },
          line: e.contour && e.epaisseur > 0 ? { color: hex(e.contour), width: e.epaisseur * 1.44 } : { type: "none" as const },
          rectRadius: e.forme === "arrondi" ? 0.12 : undefined,
        });
      }
    } else {
      slide.addImage({
        path: abs(e.src),
        ...box,
        sizing: { type: e.ajustement === "contenir" ? "contain" : "cover", w: box.w, h: box.h },
        transparency,
        rounding: e.arrondi >= 50,
      });
    }
  }
}
