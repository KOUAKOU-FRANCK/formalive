import type { NextRequest } from "next/server";
import { requireUser } from "@/lib/auth";
import { canReplace, insertDiapos } from "@/lib/diapos-batch";
import { dbError, error, json, readJson, str } from "@/lib/http";
import { findOwnedFormation } from "@/lib/owned";

/** Enregistre un lot de diapos validées par le formateur (ex. proposition de l'IA) */
export async function POST(req: NextRequest, ctx: RouteContext<"/api/formations/[id]/diapos/lot">) {
  const { id } = await ctx.params;
  const { user, err } = await requireUser(req);
  if (err) return err;
  if (!(await findOwnedFormation(user, id))) return error("Formation introuvable", 404);

  const body = await readJson(req);
  const mode = body.mode === "remplacer" ? "remplacer" : "ajouter";
  const raw = Array.isArray(body.diapos) ? body.diapos.slice(0, 100) : [];
  const diapos = raw
    .map((d) => {
      const o = (d ?? {}) as Record<string, unknown>;
      return {
        titre: str(o.titre, 255) || null,
        contenu: str(o.contenu, 5000) || null,
        notes_formateur: str(o.notes_formateur, 5000) || null,
        mesurer_comprehension: o.mesurer_comprehension !== false,
      };
    })
    .filter((d) => d.titre || d.contenu);
  if (!diapos.length) return error("Aucune diapo à ajouter");
  if (mode === "remplacer" && !(await canReplace(id))) {
    return error("Cette formation a déjà été utilisée en session : les diapos ne peuvent qu'être ajoutées.", 409);
  }
  try {
    return json(await insertDiapos(id, diapos, mode), { status: 201 });
  } catch (e) {
    return dbError(e);
  }
}
