import type { NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { AI_TYPES, AiError, type SlideForAi, proposeQuestions } from "@/lib/ai";
import { currentIndex, meteoStats } from "@/lib/domain";
import { error, int, json, readJson, str } from "@/lib/http";
import { findOwnedFormation, isUuid } from "@/lib/owned";

export const maxDuration = 300;

type Focus = "formation" | "selection" | "courante" | "difficiles";

/**
 * Propose des questions et évaluations (IA) à partir du contenu des diapos.
 * Rien n'est enregistré : le formateur valide chaque proposition (bibliothèque d'activités).
 *
 * { nombre, types[], focus, diapo_ids?, session_id? }
 *  - formation  : toute la formation (évaluation globale)
 *  - selection  : diapos choisies
 *  - courante   : diapo affichée en session (et la précédente)
 *  - difficiles : diapos où la compréhension mesurée en session est la plus faible
 */
export async function POST(req: NextRequest, ctx: RouteContext<"/api/formations/[id]/ia/questions">) {
  const { id } = await ctx.params;
  const { user, err } = await requireUser(req);
  if (err) return err;
  const formation = await findOwnedFormation(user, id);
  if (!formation) return error("Formation introuvable", 404);

  const body = await readJson(req);
  const nombre = Math.max(1, Math.min(10, int(body.nombre) ?? 3));
  const types = (Array.isArray(body.types) ? body.types : AI_TYPES).filter((t): t is (typeof AI_TYPES)[number] =>
    (AI_TYPES as readonly string[]).includes(t as string),
  );
  if (!types.length) return error("Choisissez au moins un type d'activité");
  const focus = (str(body.focus, 20) || "formation") as Focus;

  const sessionId = isUuid(body.session_id) ? body.session_id : null;
  const [diapos, session] = await Promise.all([
    prisma.diapos.findMany({ where: { formation_id: id }, orderBy: { ordre: "asc" } }),
    sessionId
      ? prisma.sessions.findFirst({
          where: { id: sessionId, formation_id: id },
          include: { meteo_comprehension: { select: { diapo_id: true, niveau: true } } },
        })
      : null,
  ]);
  if (sessionId && !session) return error("Session introuvable", 404);

  const stats = new Map(
    diapos.map((d) => [d.id, session ? meteoStats(session.meteo_comprehension.filter((m) => m.diapo_id === d.id), session.seuil_alerte_perdu) : null]),
  );
  const toAi = (d: (typeof diapos)[number]): SlideForAi => {
    const s = stats.get(d.id);
    return {
      ordre: d.ordre,
      titre: d.titre,
      contenu: d.contenu,
      notes: [d.notes_formateur, d.notes_presentateur].filter(Boolean).join("\n") || null,
      difficulte: s && s.total ? { perdu: s.perdu, aRevoir: s.aRevoir, avis: s.total } : null,
    };
  };

  let selected = diapos;
  let focusText: string | null = null;
  if (focus === "selection") {
    const ids = Array.isArray(body.diapo_ids) ? body.diapo_ids.filter(isUuid) : [];
    selected = diapos.filter((d) => ids.includes(d.id));
    if (!selected.length) return error("Sélectionnez au moins une diapo");
  } else if (focus === "courante") {
    if (!session) return error("Aucune session indiquée");
    const i = currentIndex(diapos, session.diapo_courante_id);
    selected = diapos.slice(Math.max(0, i - 1), i + 1);
    focusText = `Vérifier la compréhension de la diapo ${diapos[i]?.ordre} qui vient d'être présentée.`;
  } else if (focus === "difficiles") {
    if (!session) return error("Aucune session indiquée");
    const ranked = diapos
      .map((d) => ({ d, s: stats.get(d.id) }))
      .filter((x) => x.s && x.s.total > 0 && x.s.perdu + x.s.aRevoir > 0)
      .sort((a, b) => b.s!.perdu + b.s!.aRevoir / 2 - (a.s!.perdu + a.s!.aRevoir / 2));
    if (!ranked.length) return error("Pas encore assez d'avis de compréhension pour repérer les diapos difficiles.", 409);
    selected = ranked.slice(0, 3).map((x) => x.d);
    focusText = "Les participants ont signalé des difficultés sur ces diapos : propose des activités qui vérifient et consolident ces notions précises.";
  } else {
    focusText = "Évaluation de fin de formation couvrant les notions principales de l'ensemble des diapos.";
  }

  const withContent = selected.filter((d) => d.titre || d.contenu || d.notes_formateur || d.notes_presentateur);
  if (!withContent.length) return error("Les diapos choisies n'ont pas de texte : l'IA ne peut pas proposer de questions.", 422);

  try {
    const propositions = await proposeQuestions({
      formation,
      diapos: withContent.map(toAi),
      nombre,
      types,
      focus: [focusText, str(body.consignes, 500)].filter(Boolean).join(" ") || null,
    });
    // Correspondance numéro de diapo -> identifiant (pour « diapo suggérée »)
    const byOrdre = new Map(diapos.map((d) => [d.ordre, d.id]));
    return json({
      propositions: propositions.map((p) => ({ ...p, diapo_suggeree_id: byOrdre.get(p.diapo_ordre) ?? null })),
    });
  } catch (e) {
    if (e instanceof AiError) return error(e.message, e.status);
    throw e;
  }
}
