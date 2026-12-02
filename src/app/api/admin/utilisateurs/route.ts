import type { NextRequest } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { dbError, error, json, readJson, str } from "@/lib/http";

export async function GET(req: NextRequest) {
  const { user, err } = await requireUser(req);
  if (err) return err;
  if (user.role !== "admin") return error("Réservé aux administrateurs", 403);
  const users = await prisma.utilisateurs.findMany({
    orderBy: { cree_le: "asc" },
    select: { id: true, nom: true, email: true, role: true, actif: true, derniere_connexion: true },
  });
  return json(users);
}

/** Création d'un compte formateur (ou admin) par un administrateur */
export async function POST(req: NextRequest) {
  const { user, err } = await requireUser(req);
  if (err) return err;
  if (user.role !== "admin") return error("Réservé aux administrateurs", 403);

  const body = await readJson(req);
  const nom = str(body.nom, 120);
  const email = str(body.email, 255).toLowerCase();
  const password = str(body.password, 200);
  const role = body.role === "admin" ? "admin" : "formateur";
  if (!nom || !email || !password) return error("Nom, email et mot de passe requis");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return error("Email invalide");
  if (password.length < 8) return error("Le mot de passe doit contenir au moins 8 caractères");

  try {
    const created = await prisma.utilisateurs.create({
      data: { nom, email, role, mot_de_passe_hash: await bcrypt.hash(password, 12) },
      select: { id: true, nom: true, email: true, role: true, actif: true },
    });
    return json(created, { status: 201 });
  } catch (e) {
    if (e instanceof Error && e.message.includes("ux_utilisateurs_email")) {
      return error("Un compte existe déjà avec cet email", 409);
    }
    return dbError(e);
  }
}
