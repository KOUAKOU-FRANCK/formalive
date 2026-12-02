import { SignJWT, jwtVerify } from "jose";
import type { NextRequest } from "next/server";
import { prisma } from "./db";
import { error } from "./http";

export const AUTH_COOKIE = "fl_session";
const MAX_AGE = 60 * 60 * 24 * 7; // 7 jours

function secret() {
  const s = process.env.AUTH_SECRET;
  if (!s) throw new Error("AUTH_SECRET manquant");
  return new TextEncoder().encode(s);
}

export async function signUserToken(userId: string) {
  return new SignJWT({ sub: userId })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${MAX_AGE}s`)
    .sign(secret());
}

export const cookieOptions = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge: MAX_AGE,
};

async function userIdFromCookie(req: NextRequest): Promise<string | null> {
  const token = req.cookies.get(AUTH_COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret());
    return typeof payload.sub === "string" ? payload.sub : null;
  } catch {
    return null;
  }
}

export type CurrentUser = { id: string; nom: string; email: string; role: "admin" | "formateur" };

/**
 * Cache mémoire très court du compte (par instance serveur) : le tableau de bord
 * interroge l'API toutes les 1,5 s, relire le compte à chaque fois coûtait un
 * aller-retour de plus vers la base. Conséquence : un compte désactivé ou modifié
 * est pris en compte en 15 s au plus.
 */
const USER_TTL_MS = 15_000;
const userCache = new Map<string, { user: CurrentUser | null; exp: number }>();

export function forgetUser(id: string) {
  userCache.delete(id);
}

/** Utilisateur connecté (formateur ou admin) et actif */
export async function getUser(req: NextRequest): Promise<CurrentUser | null> {
  const id = await userIdFromCookie(req);
  if (!id) return null;
  const hit = userCache.get(id);
  if (hit && hit.exp > Date.now()) return hit.user;

  const u = await prisma.utilisateurs.findUnique({
    where: { id },
    select: { id: true, nom: true, email: true, role: true, actif: true },
  });
  const user = u && u.actif ? { id: u.id, nom: u.nom, email: u.email, role: u.role } : null;
  if (userCache.size > 1000) userCache.clear();
  userCache.set(id, { user, exp: Date.now() + USER_TTL_MS });
  return user;
}

/** À utiliser en tête de route : renvoie l'utilisateur ou une réponse 401 */
export async function requireUser(req: NextRequest) {
  const user = await getUser(req);
  return user ? { user, err: null } : { user: null, err: error("Non connecté", 401) };
}

/** Filtre Prisma : l'admin voit tout, le formateur ses propres données */
export function ownerFilter(user: CurrentUser) {
  return user.role === "admin" ? {} : { formateur_id: user.id };
}
