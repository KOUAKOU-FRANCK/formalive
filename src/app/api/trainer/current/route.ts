import type { NextRequest } from "next/server";
import { requireUser } from "@/lib/auth";
import { json } from "@/lib/http";
import { findCurrentSessionId, trainerSessionState } from "@/lib/trainer-state";

/** État de la session courante du formateur (null si aucune) */
export async function GET(req: NextRequest) {
  const { user, err } = await requireUser(req);
  if (err) return err;
  const id = await findCurrentSessionId(user);
  return json(id ? await trainerSessionState(id) : null);
}
