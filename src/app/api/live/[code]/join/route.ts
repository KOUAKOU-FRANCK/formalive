import type { NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { error, json, readJson, str } from "@/lib/http";
import { findSessionByCode, newParticipantToken } from "@/lib/domain";
import { cleanPhone } from "@/lib/people";
import { notify } from "@/lib/realtime";

/**
 * Rejoindre une session sans compte.
 * Pour la feuille de présence : nom, prénom, téléphone et organisation / structure.
 */
export async function POST(req: NextRequest, ctx: RouteContext<"/api/live/[code]/join">) {
  const { code } = await ctx.params;
  const [session, body] = await Promise.all([findSessionByCode(code), readJson(req)]);
  if (!session) return error("Aucune session ne correspond à ce code", 404);
  if (session.statut !== "planifiee" && session.statut !== "en_cours") {
    return error("Cette session est terminée", 410);
  }

  const nom = str(body.nom, 120);
  const prenom = str(body.prenom, 120);
  const structure = str(body.structure, 160);
  if (!nom) return error("Indiquez votre nom");
  if (!prenom) return error("Indiquez votre prénom");
  const telephone = cleanPhone(body.telephone);
  if (!telephone) return error("Indiquez un numéro de téléphone valide (8 à 15 chiffres)");
  if (!structure) return error("Indiquez votre organisation ou structure");

  const count = await prisma.participants.count({ where: { session_id: session.id } });
  if (count >= session.max_participants) return error("La session est complète", 409);

  const { token, hash } = newParticipantToken();
  await prisma.participants.create({
    data: { session_id: session.id, nom, prenom, telephone, structure, jeton_hash: hash },
  });
  // Le jeton n'est renvoyé qu'une fois ; la base n'en garde que l'empreinte SHA-256
  notify(session.code_acces, "formateur");
  return json({ token, code: session.code_acces }, { status: 201 });
}
