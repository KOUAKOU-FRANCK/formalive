import type { NextRequest } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/db";
import { forgetUser, requireUser } from "@/lib/auth";
import { error, json, readJson, str } from "@/lib/http";

export async function GET(req: NextRequest) {
  const { user, err } = await requireUser(req);
  if (err) return err;
  return json(user);
}

/** Modifier son nom ou son mot de passe */
export async function PATCH(req: NextRequest) {
  const { user, err } = await requireUser(req);
  if (err) return err;
  const body = await readJson(req);
  const data: { nom?: string; mot_de_passe_hash?: string } = {};

  const nom = str(body.nom, 120);
  if (nom) data.nom = nom;

  const newPassword = str(body.newPassword, 200);
  if (newPassword) {
    if (newPassword.length < 8) return error("Le mot de passe doit contenir au moins 8 caractères");
    const u = await prisma.utilisateurs.findUnique({ where: { id: user.id } });
    if (!u || !(await bcrypt.compare(str(body.currentPassword, 200), u.mot_de_passe_hash))) {
      return error("Mot de passe actuel incorrect", 403);
    }
    data.mot_de_passe_hash = await bcrypt.hash(newPassword, 12);
  }

  const u = await prisma.utilisateurs.update({
    where: { id: user.id },
    data,
    select: { id: true, nom: true, email: true, role: true },
  });
  forgetUser(user.id);
  return json(u);
}
