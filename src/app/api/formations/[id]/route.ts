import type { NextRequest } from "next/server";
import type { statut_formation } from "@prisma/client";
import { prisma } from "@/lib/db";
import { ownerFilter, requireUser } from "@/lib/auth";
import { ACTIVITY_INCLUDE } from "@/lib/domain";
import { dbError, error, int, json, optStr, readJson, str } from "@/lib/http";
import { findOwnedFormation } from "@/lib/owned";

export async function GET(
  req: NextRequest,
  ctx: RouteContext<"/api/formations/[id]">,
) {
  const { id } = await ctx.params;
  const { user, err } = await requireUser(req);
  if (err) return err;
  // Vérification du propriétaire et lecture complète en une seule requête
  const formation = await prisma.formations.findFirst({
    where: { id, ...ownerFilter(user) },
    include: {
      diapos: { orderBy: { ordre: "asc" } },
      modules: { orderBy: { ordre: "asc" } },
      supports: { orderBy: { cree_le: "desc" } },
      activites: {
        orderBy: { cree_le: "asc" },
        include: {
          ...ACTIVITY_INCLUDE,
          _count: { select: { lancements_activite: true } },
        },
      },
      sessions: {
        orderBy: { cree_le: "desc" },
        include: { _count: { select: { participants: true } } },
      },
    },
  });
  if (!formation) return error("Formation introuvable", 404);
  // BigInt (taille des supports) n'est pas sérialisable en JSON
  return json({
    ...formation,
    supports: formation.supports.map((s) => ({
      ...s,
      taille_octets: s.taille_octets?.toString() ?? null,
    })),
  });
}

const STATUTS: statut_formation[] = ["brouillon", "publiee", "archivee"];

export async function PATCH(
  req: NextRequest,
  ctx: RouteContext<"/api/formations/[id]">,
) {
  const { id } = await ctx.params;
  const { user, err } = await requireUser(req);
  if (err) return err;
  if (!(await findOwnedFormation(user, id)))
    return error("Formation introuvable", 404);

  const body = await readJson(req);
  const data: Record<string, unknown> = {};
  if (body.titre !== undefined) {
    const titre = str(body.titre, 200);
    if (!titre) return error("Le titre est requis");
    data.titre = titre;
  }
  if (body.description !== undefined)
    data.description = optStr(body.description);
  if (body.objectifs !== undefined) data.objectifs = optStr(body.objectifs);
  if (body.public_vise !== undefined)
    data.public_vise = optStr(body.public_vise, 200);
  if (body.duree_minutes !== undefined) {
    const d = int(body.duree_minutes);
    data.duree_minutes = d && d > 0 ? d : null;
  }
  if (body.statut !== undefined) {
    if (!STATUTS.includes(body.statut as statut_formation))
      return error("Statut invalide");
    data.statut = body.statut;
  }
  try {
    return json(await prisma.formations.update({ where: { id }, data }));
  } catch (e) {
    return dbError(e);
  }
}

/** F1.3 : dupliquer une formation (diapos, modules et activités) */
export async function POST(
  req: NextRequest,
  ctx: RouteContext<"/api/formations/[id]">,
) {
  const { id } = await ctx.params;
  const { user, err } = await requireUser(req);
  if (err) return err;
  if (!(await findOwnedFormation(user, id)))
    return error("Formation introuvable", 404);

  const src = await prisma.formations.findUnique({
    where: { id },
    include: {
      modules: true,
      diapos: true,
      activites: { include: ACTIVITY_INCLUDE },
    },
  });
  if (!src) return error("Formation introuvable", 404);

  const copy = await prisma.$transaction(async (tx) => {
    const f = await tx.formations.create({
      data: {
        formateur_id: user.id,
        titre: `${src.titre} (copie)`.slice(0, 200),
        description: src.description,
        objectifs: src.objectifs,
        public_vise: src.public_vise,
        duree_minutes: src.duree_minutes,
        source_id: src.id,
      },
    });
    const moduleMap = new Map<string, string>();
    for (const m of src.modules) {
      const nm = await tx.modules.create({
        data: { formation_id: f.id, titre: m.titre, ordre: m.ordre },
      });
      moduleMap.set(m.id, nm.id);
    }
    const diapoMap = new Map<string, string>();
    for (const d of src.diapos) {
      const nd = await tx.diapos.create({
        data: {
          formation_id: f.id,
          module_id: d.module_id ? moduleMap.get(d.module_id) : null,
          ordre: d.ordre,
          type: d.type,
          numero_page_source: d.numero_page_source,
          image_url: d.image_url,
          titre: d.titre,
          contenu: d.contenu,
          notes_presentateur: d.notes_presentateur,
          notes_formateur: d.notes_formateur,
          mesurer_comprehension: d.mesurer_comprehension,
        },
      });
      diapoMap.set(d.id, nd.id);
    }
    for (const a of src.activites) {
      await tx.activites.create({
        data: {
          formateur_id: user.id,
          formation_id: f.id,
          type: a.type,
          titre: a.titre,
          duree_secondes: a.duree_secondes,
          resultats_anonymes: a.resultats_anonymes,
          diapo_suggeree_id: a.diapo_suggeree_id
            ? diapoMap.get(a.diapo_suggeree_id)
            : null,
          activite_questions: {
            create: a.activite_questions.map((q) => ({
              ordre: q.ordre,
              enonce: q.enonce,
              activite_choix: {
                create: q.activite_choix.map((c) => ({
                  ordre: c.ordre,
                  libelle: c.libelle,
                  est_correct: c.est_correct,
                })),
              },
            })),
          },
        },
      });
    }
    return f;
  });
  return json(copy, { status: 201 });
}

/** Archivage (la base interdit de supprimer une formation qui a des sessions) */
export async function DELETE(
  req: NextRequest,
  ctx: RouteContext<"/api/formations/[id]">,
) {
  const { id } = await ctx.params;
  const { user, err } = await requireUser(req);
  if (err) return err;
  if (!(await findOwnedFormation(user, id)))
    return error("Formation introuvable", 404);
  const sessions = await prisma.sessions.count({ where: { formation_id: id } });
  if (sessions > 0) {
    await prisma.formations.update({
      where: { id },
      data: { statut: "archivee" },
    });
    return json({ archived: true });
  }
  try {
    await prisma.formations.delete({ where: { id } });
    return json({ deleted: true });
  } catch (e) {
    return dbError(e);
  }
}
