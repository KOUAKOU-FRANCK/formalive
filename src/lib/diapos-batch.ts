import { prisma } from "./db";

export type NewDiapo = {
  titre: string | null;
  contenu: string | null;
  image_url?: string | null;
  notes_formateur?: string | null;
  notes_presentateur?: string | null;
  mesurer_comprehension: boolean;
  support_id?: string | null;
  numero_page_source?: number | null;
};

export type Mode = "ajouter" | "remplacer";

/**
 * Remplacer n'est permis que si aucune session n'a encore utilisé la formation :
 * sinon les avis, notes et activités liés aux anciennes diapos seraient perdus.
 */
export async function canReplace(formationId: string) {
  return (await prisma.sessions.count({ where: { formation_id: formationId } })) === 0;
}

/** Insère des diapos à la suite (ou à la place) des diapos existantes, en une transaction */
export async function insertDiapos(formationId: string, diapos: NewDiapo[], mode: Mode) {
  return prisma.$transaction(async (tx) => {
    let start = 0;
    if (mode === "remplacer") {
      await tx.activites.updateMany({ where: { formation_id: formationId }, data: { diapo_suggeree_id: null } });
      await tx.diapos.deleteMany({ where: { formation_id: formationId } });
    } else {
      const last = await tx.diapos.aggregate({ where: { formation_id: formationId }, _max: { ordre: true } });
      start = last._max.ordre ?? 0;
    }
    await tx.diapos.createMany({
      data: diapos.map((d, i) => ({
        formation_id: formationId,
        ordre: start + i + 1,
        type: "creee" as const,
        // ck_diapo_contenu : une diapo créée doit avoir un titre, un contenu ou une image
        titre: d.titre || (d.contenu || d.image_url ? null : `Diapo ${start + i + 1}`),
        contenu: d.contenu || null,
        image_url: d.image_url ?? null,
        notes_formateur: d.notes_formateur || null,
        notes_presentateur: d.notes_presentateur || null,
        mesurer_comprehension: d.mesurer_comprehension,
        support_id: d.support_id ?? null,
        numero_page_source: d.numero_page_source ?? null,
      })),
    });
    await tx.formations.update({ where: { id: formationId }, data: { maj_le: new Date() } });
    return { ajoutees: diapos.length, premiere: start + 1 };
  });
}
