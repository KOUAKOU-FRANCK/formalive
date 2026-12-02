import { PDFDocument, type PDFFont, type PDFPage, StandardFonts, rgb } from "pdf-lib";

/**
 * Feuille de présence au format A4 (portrait), générée côté serveur.
 * En-tête : formation, date, horaires, formateur, lieu, groupe, code de session.
 * Tableau : N°, nom, prénom, téléphone, organisation / structure, arrivée, signature.
 * Mode « fiche vierge » : même en-tête, lignes vides à remplir à la main.
 */
export type PresenceInfo = {
  formation: string;
  formateur: string;
  date: Date | null;
  debut: Date | null;
  fin: Date | null;
  lieu: string | null;
  groupe: string | null;
  code: string;
};
export type PresenceRow = {
  nom: string;
  prenom: string | null;
  telephone: string | null;
  structure: string | null;
  arrivee: Date | null;
};

const A4 = { w: 595.28, h: 841.89 };
const M = 36; // marges
const BRAND = rgb(0.373, 0.384, 0.933); // #5F62EE
const INK = rgb(0.078, 0.102, 0.2); // #141A33
const MUTED = rgb(0.42, 0.45, 0.565);
const LINE = rgb(0.85, 0.87, 0.92);
const HEAD_BG = rgb(0.933, 0.941, 1);
const TZ = "Africa/Abidjan";

// Caractères hors Latin-1 que l'encodage WinAnsi des polices standard sait écrire
const WINANSI_EXTRA = "€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ";
// Lettres des langues ivoiriennes et ouest-africaines absentes des polices standard : lettre la plus proche
const TRANSLIT: Record<string, string> = {
  "ɔ": "o", "Ɔ": "O", "ɛ": "e", "Ɛ": "E", "ŋ": "n", "Ŋ": "N", "ɲ": "ny", "Ɲ": "Ny", "ɓ": "b", "Ɓ": "B",
  "ɗ": "d", "Ɗ": "D", "ƙ": "k", "Ƙ": "K", "ƴ": "y", "Ƴ": "Y", "ʼ": "'", "ʻ": "'",
};

/** Remplace les caractères que la police standard ne sait pas écrire (lettres rares, emoji…) */
function safe(s: string) {
  let out = "";
  for (const ch of s.normalize("NFC")) {
    if (TRANSLIT[ch]) {
      out += TRANSLIT[ch];
      continue;
    }
    const c = ch.codePointAt(0)!;
    if ((c >= 32 && c <= 126) || (c >= 160 && c <= 255) || WINANSI_EXTRA.includes(ch)) out += ch;
    else if (c === 9 || c === 10) out += " ";
    else {
      const base = ch.normalize("NFD").replace(/[̀-ͯ]/g, "");
      out += base && base.codePointAt(0)! <= 255 ? base : "?";
    }
  }
  return out;
}

/** Tronque le texte pour qu'il tienne dans la largeur donnée (avec « … ») */
function fit(text: string, font: PDFFont, size: number, width: number) {
  const t = safe(text);
  if (font.widthOfTextAtSize(t, size) <= width) return t;
  let s = t;
  while (s.length > 1 && font.widthOfTextAtSize(`${s}…`, size) > width) s = s.slice(0, -1);
  return `${s.trimEnd()}…`;
}

/** Découpe le texte en lignes (au plus `max`) pour la largeur donnée ; la dernière est tronquée si besoin */
function wrap(text: string, font: PDFFont, size: number, width: number, max = 2) {
  const words = safe(text).split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let cur = "";
  for (let i = 0; i < words.length; i++) {
    const tryLine = cur ? `${cur} ${words[i]}` : words[i];
    if (font.widthOfTextAtSize(tryLine, size) <= width) {
      cur = tryLine;
      continue;
    }
    if (cur) lines.push(cur);
    cur = words[i];
    if (lines.length === max - 1) {
      lines.push(fit(words.slice(i).join(" "), font, size, width));
      return lines;
    }
  }
  if (cur) lines.push(fit(cur, font, size, width));
  return lines.slice(0, max);
}

const fmtDate = (d: Date) =>
  new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: TZ }).format(d);
const fmtTime = (d: Date) => new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: TZ }).format(d);
const fmtStamp = (d: Date) =>
  new Intl.DateTimeFormat("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: TZ }).format(d);

const COLS = [
  { key: "n", titre: "N°", w: 24 },
  { key: "nom", titre: "Nom", w: 92 },
  { key: "prenom", titre: "Prénom", w: 84 },
  { key: "telephone", titre: "Téléphone", w: 96 },
  { key: "structure", titre: "Organisation / structure", w: 112 },
  { key: "arrivee", titre: "Arrivée", w: 42 },
  { key: "signature", titre: "Signature", w: 0 }, // le reste de la largeur
] as const;

export async function buildPresencePdf(info: PresenceInfo, rows: PresenceRow[], opts: { vierge?: boolean; lignes?: number } = {}) {
  const doc = await PDFDocument.create();
  doc.setTitle(safe(`Feuille de présence - ${info.formation}`));
  doc.setAuthor(safe(info.formateur));
  doc.setCreator("FormaLive");
  doc.setProducer("FormaLive");
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);

  const tableW = A4.w - 2 * M;
  const widths = COLS.map((c) => (c.w || tableW - COLS.reduce((a, x) => a + x.w, 0)));
  const ROW_H = 24; // deux lignes de texte par cellule au besoin
  const HEAD_H = 20;
  const FOOT = 40;

  const pages: PDFPage[] = [];
  const text = (p: PDFPage, t: string, x: number, y: number, size: number, f = font, color = INK) =>
    p.drawText(safe(t), { x, y, size, font: f, color });

  /** En-tête complet (première page) ou réduit (pages suivantes) ; renvoie le y de départ du tableau */
  function header(p: PDFPage, first: boolean) {
    let y = A4.h - M;
    // Bandeau marque + titre
    p.drawRectangle({ x: M, y: y - 4, width: 4, height: 22, color: BRAND });
    text(p, "Forma", M + 12, y + 2, 16, bold);
    text(p, "Live", M + 12 + bold.widthOfTextAtSize("Forma", 16), y + 2, 16, bold, BRAND);
    const titre = opts.vierge ? "FEUILLE DE PRÉSENCE (à remplir)" : "FEUILLE DE PRÉSENCE";
    text(p, titre, A4.w - M - bold.widthOfTextAtSize(safe(titre), 14), y + 3, 14, bold);
    y -= 18;
    p.drawLine({ start: { x: M, y }, end: { x: A4.w - M, y }, thickness: 1, color: BRAND });
    y -= 10;

    if (!first) {
      text(p, fit(info.formation, bold, 10, tableW * 0.7), M, y - 10, 10, bold);
      if (info.date) text(p, fmtDate(info.date), A4.w - M - font.widthOfTextAtSize(safe(fmtDate(info.date)), 9), y - 10, 9, font, MUTED);
      return y - 24;
    }

    // Encadré d'informations sur la session
    const horaires =
      info.debut && info.fin ? `${fmtTime(info.debut)} - ${fmtTime(info.fin)}` : info.debut ? `à partir de ${fmtTime(info.debut)}` : "";
    const lignes: [string, string][] = [
      ["Formation", info.formation],
      ["Date", info.date ? fmtDate(info.date) + (horaires ? `  (${horaires})` : "") : "____ / ____ / ________"],
      ["Formateur", info.formateur],
      ["Lieu", info.lieu ?? ""],
      ["Groupe", info.groupe ?? ""],
      ["Code de session", info.code],
    ];
    const boxH = lignes.length * 15 + 14;
    p.drawRectangle({ x: M, y: y - boxH, width: tableW, height: boxH, color: rgb(0.97, 0.975, 0.99), borderColor: LINE, borderWidth: 0.8 });
    let ly = y - 16;
    for (const [k, v] of lignes) {
      text(p, `${k} :`, M + 10, ly, 9.5, bold, MUTED);
      text(p, fit(v || "", k === "Formation" ? bold : font, 10, tableW - 120), M + 105, ly, 10, k === "Formation" ? bold : font);
      ly -= 15;
    }
    return y - boxH - 16;
  }

  function tableHeader(p: PDFPage, y: number) {
    p.drawRectangle({ x: M, y: y - HEAD_H, width: tableW, height: HEAD_H, color: HEAD_BG });
    let x = M;
    COLS.forEach((c, i) => {
      text(p, fit(c.titre, bold, 8.5, widths[i] - 6), x + 4, y - 13.5, 8.5, bold);
      x += widths[i];
    });
    return y - HEAD_H;
  }

  function drawRow(p: PDFPage, y: number, i: number, r: PresenceRow | null) {
    const cells = r
      ? [String(i + 1), r.nom.toUpperCase(), r.prenom ?? "", r.telephone ?? "", r.structure ?? "", r.arrivee ? fmtTime(r.arrivee) : "", ""]
      : [String(i + 1), "", "", "", "", "", ""];
    if (i % 2 === 1) p.drawRectangle({ x: M, y: y - ROW_H, width: tableW, height: ROW_H, color: rgb(0.985, 0.988, 0.996) });
    let x = M;
    cells.forEach((c, k) => {
      if (c) {
        const f = k === 1 ? bold : font;
        // Nom, prénom et structure peuvent passer sur deux lignes ; les autres colonnes restent sur une
        const lines = k >= 1 && k <= 4 && k !== 3 ? wrap(c, f, 8.5, widths[k] - 8, 2) : [fit(c, f, 9, widths[k] - 8)];
        const size = lines.length > 1 ? 8 : 9;
        const lh = size + 1.5;
        const startY = y - ROW_H / 2 + ((lines.length - 1) * lh) / 2 - size / 2 + 1;
        lines.forEach((l, li) => text(p, l, x + 4, startY - li * lh, size, f, k === 0 ? MUTED : INK));
      }
      x += widths[k];
    });
    // Grille
    p.drawLine({ start: { x: M, y: y - ROW_H }, end: { x: M + tableW, y: y - ROW_H }, thickness: 0.5, color: LINE });
    return y - ROW_H;
  }

  function verticals(p: PDFPage, top: number, bottom: number) {
    let x = M;
    for (let i = 0; i <= COLS.length; i++) {
      p.drawLine({ start: { x, y: top }, end: { x, y: bottom }, thickness: 0.5, color: LINE });
      x += widths[i] ?? 0;
    }
  }

  const items: (PresenceRow | null)[] = opts.vierge ? Array.from({ length: opts.lignes ?? 25 }, () => null) : rows;
  let page = doc.addPage([A4.w, A4.h]);
  pages.push(page);
  let y = header(page, true);
  let top = y;
  y = tableHeader(page, y);

  items.forEach((r, i) => {
    if (y - ROW_H < M + FOOT) {
      verticals(page, top, y);
      page = doc.addPage([A4.w, A4.h]);
      pages.push(page);
      y = header(page, false);
      top = y;
      y = tableHeader(page, y);
    }
    y = drawRow(page, y, i, r);
  });
  if (!items.length) {
    text(page, "Aucun participant inscrit.", M + 8, y - 16, 9.5, font, MUTED);
    y -= 24;
  }
  verticals(page, top, y);

  // Récapitulatif et signature du formateur
  const bloc = 70;
  if (y - bloc < M + FOOT) {
    page = doc.addPage([A4.w, A4.h]);
    pages.push(page);
    y = header(page, false);
  }
  y -= 22;
  text(page, opts.vierge ? "Nombre de présents : ________" : `Nombre de présents : ${rows.length}`, M, y, 10, bold);
  text(page, "Signature du formateur :", A4.w / 2 + 10, y, 10, bold);
  page.drawRectangle({ x: A4.w / 2 + 10, y: y - 50, width: A4.w / 2 - 10 - M, height: 42, borderColor: LINE, borderWidth: 0.8 });
  text(page, safe(info.formateur), A4.w / 2 + 16, y - 46, 8.5, font, MUTED);

  // Pied de page sur toutes les pages
  const stamp = `Document généré le ${fmtStamp(new Date())} - FormaLive`;
  pages.forEach((p, i) => {
    p.drawLine({ start: { x: M, y: M + 14 }, end: { x: A4.w - M, y: M + 14 }, thickness: 0.5, color: LINE });
    text(p, stamp, M, M, 8, font, MUTED);
    const num = `Page ${i + 1} / ${pages.length}`;
    text(p, num, A4.w - M - font.widthOfTextAtSize(num, 8), M, 8, font, MUTED);
  });

  return doc.save();
}
