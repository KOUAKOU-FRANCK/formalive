/* eslint-disable @next/next/no-img-element */
import Image from "next/image";
import { parseLayout } from "@/lib/layout";
import { LayoutView } from "./LayoutView";
export type SlideData = {
  type?: string; // "importee" | "creee"
  titre?: string | null;
  contenu?: string | null;
  image_url?: string | null;
  /** Mise en page libre (éditeur) : prioritaire sur l'affichage automatique */
  mise_en_page?: unknown;
};

/** URL affichable par le navigateur (les adresses blob:// du seed ne le sont pas) */
export function displayableUrl(url?: string | null) {
  return url && /^(https?:\/\/|\/)/i.test(url) ? url : null;
}

/**
 * Image de diapo : les images du site (/images/…) passent par next/image
 * (redimensionnées, WebP/AVIF), les images externes sont chargées en différé.
 */
function SlideImage({ src, alt, className, sizes }: { src: string; alt: string; className: string; sizes: string }) {
  if (src.startsWith("/")) {
    return <Image src={src} alt={alt} fill sizes={sizes} className={className} />;
  }
  return <img src={src} alt={alt} loading="lazy" decoding="async" className={`absolute ${className}`} />;
}

/**
 * Contenu d'une diapo créée : lignes de texte libre (introduction),
 * puis une ligne commençant par « - », « • » ou « 1. » par point clé.
 */
export function parseContenu(contenu?: string | null) {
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

/**
 * Rendu d'une diapo au format 16:10. Les tailles suivent la largeur du conteneur
 * (unités cqw) : la même diapo s'affiche en vignette comme en plein écran.
 */
export function Slide({
  slide,
  className = "",
  sizes = "(max-width: 768px) 100vw, 50vw",
}: {
  slide: SlideData;
  className?: string;
  /** Largeur d'affichage, pour que le navigateur télécharge une image à la bonne taille */
  sizes?: string;
}) {
  const layout = slide.mise_en_page ? parseLayout(slide.mise_en_page) : null;
  if (layout) return <LayoutView layout={layout} className={className} />;

  const img = displayableUrl(slide.image_url);
  const frame = `@container relative aspect-[16/10] w-full overflow-hidden rounded-xl ${className}`;

  if (slide.type === "importee") {
    return (
      <div className={`${frame} bg-white`}>
        {img ? (
          <SlideImage src={img} alt={slide.titre ?? "Diapo"} sizes={sizes} className="inset-0 h-full w-full object-contain" />
        ) : (
          <div className="flex h-full flex-col items-center justify-center bg-gradient-to-br from-[#f6f7fb] to-[#e9ecf4] p-[6cqw] text-center">
            <p className="text-[4.5cqw] leading-tight font-bold text-ink">{slide.titre ?? "Diapo importée"}</p>
            <p className="mt-[2cqw] text-[1.8cqw] text-muted">Image de la diapo non disponible</p>
          </div>
        )}
      </div>
    );
  }

  const { intro, points } = parseContenu(slide.contenu);
  return (
    <div className={`${frame} bg-gradient-to-br from-[#f6f7fb] to-[#e9ecf4]`}>
      {img && (
        <div className="absolute inset-y-0 right-0 w-[44%]">
          <SlideImage src={img} alt="" sizes={sizes} className="inset-0 h-full w-full object-cover" />
        </div>
      )}
      <div className={`relative flex h-full flex-col justify-center px-[7cqw] ${img ? "w-[58%]" : "w-full"}`}>
        {slide.titre && (
          <h2 className="text-[5.4cqw] leading-[1.1] font-bold tracking-tight text-ink">{slide.titre}</h2>
        )}
        {intro && <p className="mt-[2.6cqw] text-[2.4cqw] leading-snug text-ink/85">{intro}</p>}
        {points.length > 0 && (
          <>
            <span className="mt-[3.4cqw] block h-[0.45cqw] w-[6cqw] rounded-full bg-brand-500" />
            <ol className="mt-[3cqw] space-y-[1.7cqw]">
              {points.map((b, i) => (
                <li key={i} className="flex items-center gap-[1.8cqw] text-[2.1cqw] text-ink/90">
                  <span className="flex aspect-square w-[3.8cqw] shrink-0 items-center justify-center rounded-full bg-brand-500 text-[1.7cqw] font-semibold text-white">
                    {i + 1}
                  </span>
                  {b}
                </li>
              ))}
            </ol>
          </>
        )}
      </div>
    </div>
  );
}
