import type { NextRequest } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/db";
import { AUTH_COOKIE, cookieOptions, signUserToken } from "@/lib/auth";
import { error, json, readJson, str } from "@/lib/http";

export async function POST(req: NextRequest) {
  const body = await readJson(req);
  const email = str(body.email, 255).toLowerCase();
  const password = str(body.password, 200);
  if (!email || !password) return error("Email et mot de passe requis");

  // L'index unique de la base porte sur lower(email)
  const user = await prisma.utilisateurs.findFirst({
    where: { email: { equals: email, mode: "insensitive" } },
  });
  const ok =
    user &&
    user.actif &&
    user.mot_de_passe_hash.startsWith("$2") &&
    (await bcrypt.compare(password, user.mot_de_passe_hash));
  if (!user || !ok) return error("Identifiants incorrects", 401);

  await prisma.utilisateurs.update({ where: { id: user.id }, data: { derniere_connexion: new Date() } });
  const res = json({ id: user.id, nom: user.nom, role: user.role });
  res.cookies.set(AUTH_COOKIE, await signUserToken(user.id), cookieOptions);
  return res;
}
