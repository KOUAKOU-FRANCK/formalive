import type { NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { ownerFilter, requireUser } from "@/lib/auth";
import { error, int, json, optStr, readJson, str } from "@/lib/http";

export async function GET(req: NextRequest) {
  const { user, err } = await requireUser(req);
  if (err) return err;
  const formations = await prisma.formations.findMany({
    where: { ...ownerFilter(user), statut: { not: "archivee" } },
    orderBy: { maj_le: "desc" },
    include: {
      utilisateurs: { select: { nom: true } },
      _count: { select: { diapos: true, activites: true, sessions: true } },
      sessions: {
        orderBy: { cree_le: "desc" },
        take: 5,
        select: {
          id: true, code_acces: true, statut: true, titre_groupe: true, lieu: true,
          date_prevue: true, demarree_le: true, terminee_le: true,
          _count: { select: { participants: true } },
        },
      },
    },
  });
  return json(formations);
}

export async function POST(req: NextRequest) {
  const { user, err } = await requireUser(req);
  if (err) return err;
  const body = await readJson(req);
  const titre = str(body.titre, 200);
  if (!titre) return error("Le titre est requis");
  const duree = int(body.duree_minutes);

  const formation = await prisma.formations.create({
    data: {
      formateur_id: user.id,
      titre,
      description: optStr(body.description),
      objectifs: optStr(body.objectifs),
      public_vise: optStr(body.public_vise, 200),
      duree_minutes: duree && duree > 0 ? duree : null,
      // Diapo de titre créée d'office
      diapos: { create: [{ ordre: 1, type: "creee", titre, mesurer_comprehension: false }] },
    },
  });
  return json(formation, { status: 201 });
}
