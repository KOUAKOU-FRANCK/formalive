import type { NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { newParticipantToken } from "@/lib/domain";
import { error, json, optStr, readJson, str } from "@/lib/http";
import { findOwnedSession } from "@/lib/owned";
import { cleanPhone, fullName } from "@/lib/people";
import { notify } from "@/lib/realtime";

/** F8 : ajout manuel d'un participant sans téléphone (pour la feuille de présence) */
export async function POST(req: NextRequest, ctx: RouteContext<"/api/trainer/sessions/[id]/participants">) {
  const { id } = await ctx.params;
  const { user, err } = await requireUser(req);
  if (err) return err;
  const [session, body] = await Promise.all([findOwnedSession(user, id), readJson(req)]);
  if (!session) return error("Session introuvable", 404);

  const nom = str(body.nom, 120);
  if (!nom) return error("Le nom est requis");
  // Téléphone facultatif ici (personne sans téléphone), mais vérifié s'il est saisi
  const telRaw = str(body.telephone, 30);
  const telephone = telRaw ? cleanPhone(telRaw) : null;
  if (telRaw && !telephone) return error("Numéro de téléphone invalide (8 à 15 chiffres)");

  const { hash } = newParticipantToken(); // jeton jamais communiqué
  const p = await prisma.participants.create({
    data: {
      session_id: id,
      nom,
      prenom: optStr(body.prenom, 120),
      telephone,
      structure: optStr(body.structure, 160),
      jeton_hash: hash,
      ajoute_manuellement: true,
    },
  });
  notify(session.code_acces, "formateur");
  return json({ id: p.id, nom: fullName(p) }, { status: 201 });
}
