import type { NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { ownerFilter, requireUser } from "@/lib/auth";
import { error } from "@/lib/http";
import { buildPresencePdf } from "@/lib/presence-pdf";

const cell = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
const fileBase = (titre: string, code: string) =>
  `presence-${titre.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\w]+/g, "-").replace(/^-|-$/g, "").slice(0, 40).toLowerCase()}-${code}`;

/**
 * Feuille de présence d'une session.
 *  - ?format=pdf            : PDF A4 (en-tête : formation, date, formateur, lieu…)
 *  - ?format=pdf&vierge=1   : fiche A4 vierge à faire remplir sur papier (&lignes=25)
 *  - sinon                  : CSV (ouvrable dans Excel)
 */
export async function GET(req: NextRequest, ctx: RouteContext<"/api/trainer/sessions/[id]/presence">) {
  const { id } = await ctx.params;
  const { user, err } = await requireUser(req);
  if (err) return err;

  // Session, formation, formateur et participants en une requête
  const session = await prisma.sessions.findFirst({
    where: { id, ...ownerFilter(user) },
    include: {
      formations: { select: { titre: true } },
      utilisateurs: { select: { nom: true } },
      participants: {
        orderBy: [{ nom: "asc" }, { prenom: "asc" }],
        select: { nom: true, prenom: true, telephone: true, structure: true, connecte_le: true, ajoute_manuellement: true },
      },
    },
  });
  if (!session) return error("Session introuvable", 404);

  const sp = req.nextUrl.searchParams;
  const base = fileBase(session.formations.titre, session.code_acces);

  if (sp.get("format") === "pdf") {
    const vierge = sp.get("vierge") === "1";
    const lignes = Math.max(5, Math.min(200, Number(sp.get("lignes")) || 25));
    const pdf = await buildPresencePdf(
      {
        formation: session.formations.titre,
        formateur: session.utilisateurs.nom,
        date: vierge && !session.date_prevue && !session.demarree_le ? null : session.demarree_le ?? session.date_prevue ?? session.cree_le,
        debut: vierge ? null : session.demarree_le,
        fin: vierge ? null : session.terminee_le,
        lieu: session.lieu,
        groupe: session.titre_groupe,
        code: session.code_acces,
      },
      session.participants.map((p) => ({ nom: p.nom, prenom: p.prenom, telephone: p.telephone, structure: p.structure, arrivee: p.connecte_le })),
      { vierge, lignes },
    );
    return new Response(Buffer.from(pdf), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `${sp.get("telecharger") === "1" ? "attachment" : "inline"}; filename="${base}${vierge ? "-vierge" : ""}.pdf"`,
        "Cache-Control": "private, no-store",
      },
    });
  }

  const lines = [
    ["Nom", "Prénom", "Téléphone", "Organisation / structure", "Arrivée", "Ajout manuel"].map(cell).join(";"),
    ...session.participants.map((r) =>
      [
        r.nom,
        r.prenom,
        r.telephone,
        r.structure,
        new Date(r.connecte_le).toLocaleString("fr-FR", { timeZone: "Africa/Abidjan" }),
        r.ajoute_manuellement ? "oui" : "non",
      ]
        .map(cell)
        .join(";"),
    ),
  ];
  // BOM pour qu'Excel lise correctement les accents
  return new Response("﻿" + lines.join("\r\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${base}.csv"`,
      "Cache-Control": "private, no-store",
    },
  });
}
