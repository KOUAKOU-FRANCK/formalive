import JSZip from "jszip";

/**
 * Lecture d'un fichier PowerPoint (.pptx) : titres, textes, notes du présentateur
 * et image principale de chaque diapo, dans l'ordre de la présentation.
 * Le .pptx est une archive ZIP de fichiers XML (format Office Open XML).
 */
export type PptxSlide = {
  numero: number;
  titre: string;
  introduction: string;
  points: string[];
  notes: string;
  image: { data: Buffer; ext: string } | null;
};

const decode = (s: string) =>
  s
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&amp;/g, "&");

/** Paragraphes (<a:p>) d'un fragment XML, chacun réduit à son texte */
function paragraphs(xml: string) {
  const out: string[] = [];
  for (const m of xml.matchAll(/<a:p\b[^>]*>([\s\S]*?)<\/a:p>/g)) {
    const text = [...m[1].matchAll(/<a:t(?:\s[^>]*)?>([\s\S]*?)<\/a:t>/g)].map((t) => decode(t[1])).join("");
    const clean = text.replace(/\s+/g, " ").trim();
    if (clean) out.push(clean);
  }
  return out;
}

function placeholderType(shapeXml: string) {
  const ph = shapeXml.match(/<p:ph\b([^>]*)\/?>/);
  if (!ph) return null;
  return ph[1].match(/\btype="([^"]+)"/)?.[1] ?? "body";
}

/** Relations d'une partie : rId -> { type, target résolu } */
async function rels(zip: JSZip, partPath: string) {
  const dir = partPath.slice(0, partPath.lastIndexOf("/"));
  const file = `${dir}/_rels/${partPath.slice(partPath.lastIndexOf("/") + 1)}.rels`;
  const xml = (await zip.file(file)?.async("string")) ?? "";
  const map = new Map<string, { type: string; target: string }>();
  for (const m of xml.matchAll(/<Relationship\b([^>]*)\/?>/g)) {
    const id = m[1].match(/\bId="([^"]+)"/)?.[1];
    const type = m[1].match(/\bType="([^"]+)"/)?.[1] ?? "";
    const target = m[1].match(/\bTarget="([^"]+)"/)?.[1];
    const external = /TargetMode="External"/.test(m[1]);
    if (!id || !target || external) continue;
    map.set(id, { type, target: resolve(dir, target) });
  }
  return map;
}

function resolve(dir: string, target: string) {
  if (target.startsWith("/")) return target.slice(1);
  const parts = dir.split("/");
  for (const seg of target.split("/")) {
    if (seg === "..") parts.pop();
    else if (seg !== ".") parts.push(seg);
  }
  return parts.join("/");
}

const IMAGE_EXT = /\.(png|jpe?g|gif|webp|bmp|tiff?)$/i;

export class PptxError extends Error {}

export async function parsePptx(buf: Buffer): Promise<PptxSlide[]> {
  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(buf);
  } catch {
    throw new PptxError("Ce fichier n'est pas un PowerPoint (.pptx) valide.");
  }
  const presXml = await zip.file("ppt/presentation.xml")?.async("string");
  if (!presXml) {
    throw new PptxError("Fichier PowerPoint non reconnu. Les anciens fichiers .ppt doivent être enregistrés au format .pptx.");
  }
  const presRels = await rels(zip, "ppt/presentation.xml");
  const order = [...presXml.matchAll(/<p:sldId\b[^>]*\br:id="([^"]+)"/g)]
    .map((m) => presRels.get(m[1])?.target)
    .filter((t): t is string => Boolean(t));
  if (!order.length) throw new PptxError("Aucune diapo trouvée dans ce fichier.");

  const slides: PptxSlide[] = [];
  for (const [i, path] of order.entries()) {
    const xml = (await zip.file(path)?.async("string")) ?? "";
    // Diapos masquées : ignorées
    if (/<p:sld\b[^>]*\bshow="0"/.test(xml)) continue;
    const slideRels = await rels(zip, path);

    let titre = "";
    let introduction = "";
    const points: string[] = [];
    for (const sp of xml.matchAll(/<p:sp\b[^>]*>([\s\S]*?)<\/p:sp>/g)) {
      const type = placeholderType(sp[1]);
      if (type && ["sldNum", "dt", "ftr"].includes(type)) continue;
      const lines = paragraphs(sp[1]);
      if (!lines.length) continue;
      if ((type === "title" || type === "ctrTitle") && !titre) titre = lines.join(" ");
      else if (type === "subTitle" && !introduction) introduction = lines.join(" ");
      else points.push(...lines);
    }
    // Tableaux et autres cadres : chaque ligne de texte devient un point
    for (const gf of xml.matchAll(/<p:graphicFrame\b[^>]*>([\s\S]*?)<\/p:graphicFrame>/g)) {
      points.push(...paragraphs(gf[1]));
    }
    if (!titre && points.length) titre = points.shift()!;

    // Notes du présentateur
    let notes = "";
    const notesRel = [...slideRels.values()].find((r) => r.type.endsWith("/notesSlide"));
    if (notesRel) {
      const nx = (await zip.file(notesRel.target)?.async("string")) ?? "";
      const parts: string[] = [];
      for (const sp of nx.matchAll(/<p:sp\b[^>]*>([\s\S]*?)<\/p:sp>/g)) {
        const type = placeholderType(sp[1]);
        if (type === "body") parts.push(...paragraphs(sp[1]));
      }
      notes = parts.join("\n");
    }

    // Image principale : la plus lourde parmi les images réellement affichées
    let image: PptxSlide["image"] = null;
    let best = 0;
    for (const m of xml.matchAll(/r:embed="([^"]+)"/g)) {
      const rel = slideRels.get(m[1]);
      if (!rel || !IMAGE_EXT.test(rel.target)) continue;
      const file = zip.file(rel.target);
      if (!file) continue;
      const data = await file.async("nodebuffer");
      if (data.length > best && data.length > 15_000) {
        best = data.length;
        image = { data, ext: rel.target.split(".").pop()!.toLowerCase() };
      }
    }

    slides.push({
      numero: i + 1,
      titre: titre.slice(0, 255),
      introduction: introduction.slice(0, 1000),
      points: points.map((p) => p.slice(0, 300)).slice(0, 12),
      notes: notes.slice(0, 5000),
      image,
    });
  }
  return slides;
}
