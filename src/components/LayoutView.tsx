/* eslint-disable @next/next/no-img-element */
import type { CSSProperties, ReactNode } from "react";
import type { LayoutElement, SlideLayout, TextElement } from "@/lib/layout";

/** Police CSS correspondant aux polices proposées dans l'éditeur */
export function fontStack(p: string) {
  return p === "Inter" ? "var(--font-inter), Arial, sans-serif" : `"${p}", Arial, sans-serif`;
}

export function boxStyle(e: LayoutElement): CSSProperties {
  return {
    position: "absolute",
    left: `${e.x}%`,
    top: `${e.y}%`,
    width: `${e.w}%`,
    height: `${e.h}%`,
    transform: e.rot ? `rotate(${e.rot}deg)` : undefined,
    opacity: e.opacite,
  };
}

export function textStyle(e: TextElement): CSSProperties {
  return {
    fontFamily: fontStack(e.police),
    fontSize: `${e.taille}cqw`,
    lineHeight: e.interligne,
    color: e.couleur,
    fontWeight: e.gras ? 700 : 400,
    fontStyle: e.italique ? "italic" : "normal",
    textDecoration: e.souligne ? "underline" : "none",
    textAlign: e.aligne === "centre" ? "center" : e.aligne === "droite" ? "right" : "left",
    background: e.fond ?? undefined,
    padding: e.fond ? "0.6cqw 1.2cqw" : undefined,
    display: "flex",
    flexDirection: "column",
    justifyContent: e.vertical === "milieu" ? "center" : e.vertical === "bas" ? "flex-end" : "flex-start",
    overflow: "hidden",
    overflowWrap: "anywhere",
  };
}

/** Contenu d'une zone de texte : lignes simples, à puces ou numérotées */
export function TextContent({ e }: { e: TextElement }) {
  const lines = e.texte.split("\n");
  if (e.liste === "aucune") {
    return <div style={{ whiteSpace: "pre-wrap" }}>{e.texte || " "}</div>;
  }
  const items = lines.filter((l) => l.trim() !== "");
  const Tag = e.liste === "numeros" ? "ol" : "ul";
  return (
    <Tag style={{ listStyle: e.liste === "numeros" ? "decimal" : "disc", paddingLeft: "1.3em", margin: 0 }}>
      {items.map((l, i) => (
        <li key={i} style={{ marginBottom: "0.25em" }}>
          {l}
        </li>
      ))}
    </Tag>
  );
}

export function ElementView({ e, children }: { e: LayoutElement; children?: ReactNode }) {
  if (e.type === "texte") {
    return (
      <div style={{ ...boxStyle(e), ...textStyle(e) }}>
        <TextContent e={e} />
        {children}
      </div>
    );
  }
  if (e.type === "image") {
    return (
      <div style={{ ...boxStyle(e), overflow: "hidden", borderRadius: `${e.arrondi}%` }}>
        <img
          src={e.src}
          alt=""
          loading="lazy"
          decoding="async"
          draggable={false}
          style={{ width: "100%", height: "100%", objectFit: e.ajustement === "contenir" ? "contain" : "cover", display: "block" }}
        />
        {children}
      </div>
    );
  }
  const radius = e.forme === "ellipse" ? "50%" : e.forme === "arrondi" ? "12%" : e.forme === "ligne" ? "999px" : 0;
  return (
    <div
      style={{
        ...boxStyle(e),
        background: e.remplissage ?? "transparent",
        border: e.contour && e.epaisseur > 0 ? `${e.epaisseur * 0.2}cqw solid ${e.contour}` : undefined,
        borderRadius: radius,
      }}
    >
      {children}
    </div>
  );
}

/** Rendu d'une mise en page libre, au format 16:10, proportionnel à la largeur */
export function LayoutView({ layout, className = "" }: { layout: SlideLayout; className?: string }) {
  return (
    <div
      className={`@container relative aspect-[16/10] w-full overflow-hidden rounded-xl ${className}`}
      style={{
        background: layout.fond.image ? `center / cover no-repeat url("${layout.fond.image}")` : layout.fond.couleur,
        backgroundColor: layout.fond.couleur,
      }}
    >
      {layout.elements.map((e) => (
        <ElementView key={e.id} e={e} />
      ))}
    </div>
  );
}
