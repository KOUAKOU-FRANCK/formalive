// Définit (ou réinitialise) le mot de passe d'un compte, ou crée le compte s'il n'existe pas.
// Usage : node scripts/set-password.mjs <email> <mot-de-passe> [nom] [admin|formateur]
import bcrypt from "bcryptjs";
import { PrismaClient } from "@prisma/client";

const [email, password, nom, role] = process.argv.slice(2);
if (!email || !password) {
  console.error("Usage : node scripts/set-password.mjs <email> <mot-de-passe> [nom] [admin|formateur]");
  process.exit(1);
}
if (password.length < 8) {
  console.error("Le mot de passe doit contenir au moins 8 caractères.");
  process.exit(1);
}

const prisma = new PrismaClient();
try {
  const hash = await bcrypt.hash(password, 12);
  const existing = await prisma.utilisateurs.findFirst({
    where: { email: { equals: email, mode: "insensitive" } },
  });
  if (existing) {
    await prisma.utilisateurs.update({
      where: { id: existing.id },
      data: { mot_de_passe_hash: hash, actif: true },
    });
    console.log(`Mot de passe mis à jour pour ${existing.email} (${existing.role}).`);
  } else {
    const u = await prisma.utilisateurs.create({
      data: {
        email: email.toLowerCase(),
        nom: nom || email.split("@")[0],
        role: role === "admin" ? "admin" : "formateur",
        mot_de_passe_hash: hash,
      },
    });
    console.log(`Compte créé : ${u.email} (${u.role}).`);
  }
} finally {
  await prisma.$disconnect();
}
