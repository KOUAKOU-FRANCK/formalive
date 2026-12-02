import { prisma } from "./db";
import type { CurrentUser } from "./auth";
import { ownerFilter } from "./auth";

export function findOwnedFormation(user: CurrentUser, id: string) {
  return prisma.formations.findFirst({ where: { id, ...ownerFilter(user) } });
}

export function findOwnedSession(user: CurrentUser, id: string) {
  return prisma.sessions.findFirst({ where: { id, ...ownerFilter(user) } });
}

export function findOwnedDiapo(user: CurrentUser, id: string) {
  return prisma.diapos.findFirst({
    where: { id, ...(user.role === "admin" ? {} : { formations: { formateur_id: user.id } }) },
  });
}

export function findOwnedActivite(user: CurrentUser, id: string) {
  return prisma.activites.findFirst({ where: { id, ...ownerFilter(user) } });
}

/** Les UUID invalides font échouer Postgres : on les filtre en amont */
export const isUuid = (v: unknown): v is string =>
  typeof v === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
