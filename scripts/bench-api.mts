// Mesure les routes API principales : temps de réponse, nombre de requêtes SQL, taille de la réponse.
// Usage : npx tsx scripts/bench-api.ts [code-session]
// Crée un participant de test le temps de la mesure, puis le supprime (fn_supprimer_participant).
import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import { NextRequest } from "next/server";

type Q = { query: string; duration: number };
const queries: Q[] = [];
import { PrismaPg } from "@prisma/adapter-pg";
// Même connexion que l'application (src/lib/db.ts), avec journal des requêtes
const url = new URL(process.env.DATABASE_URL!);
for (const p of ["pgbouncer", "connection_limit"]) url.searchParams.delete(p);
const local = url.hostname === "localhost";
const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: url.toString(), max: local ? 1 : 5, ssl: local ? false : { rejectUnauthorized: false } }),
  log: [{ emit: "event", level: "query" }],
});
prisma.$on("query", (e) => queries.push({ query: e.query, duration: Number(e.duration) }));
(globalThis as unknown as { prisma: PrismaClient }).prisma = prisma;

const { signUserToken } = await import("../src/lib/auth");
const current = await import("../src/app/api/trainer/current/route");
const live = await import("../src/app/api/live/[code]/route");
const join = await import("../src/app/api/live/[code]/join/route");
const formations = await import("../src/app/api/formations/route");
const me = await import("../src/app/api/auth/me/route");
const formationDetail = await import("../src/app/api/formations/[id]/route");
const resultatsRoute = await import("../src/app/api/live/[code]/resultats/route");

const code = process.argv[2] ?? "PBETH1";
const trainer = await prisma.utilisateurs.findFirstOrThrow({ where: { email: "formateur@formalive.app" } });
const cookie = `fl_session=${await signUserToken(trainer.id)}`;

async function measure(label: string, fn: () => Promise<Response>, runs = 5) {
  await fn(); // chauffe (connexion)
  const times: number[] = [];
  let n = 0;
  let size = 0;
  for (let i = 0; i < runs; i++) {
    queries.length = 0;
    const t = performance.now();
    const res = await fn();
    const body = await res.text();
    times.push(performance.now() - t);
    n = queries.length;
    size = body.length;
  }
  times.sort((a, b) => a - b);
  console.log(
    `${label.padEnd(34)} ${times[Math.floor(runs / 2)].toFixed(0).padStart(5)} ms  ${String(n).padStart(3)} requêtes SQL  ${(size / 1024).toFixed(1).padStart(6)} Ko`,
  );
}

const req = (url: string, headers: Record<string, string> = {}) =>
  new NextRequest(`http://localhost${url}`, { headers });
const params = <T,>(p: T) => ({ params: Promise.resolve(p) });

await measure("GET /api/auth/me", () => me.GET(req("/api/auth/me", { cookie })));
await measure("GET /api/formations", () => formations.GET(req("/api/formations", { cookie })));
await measure("GET /api/trainer/current", () => current.GET(req("/api/trainer/current", { cookie })));
const demo = await prisma.formations.findFirst({ where: { formateur_id: trainer.id }, orderBy: { maj_le: "desc" } });
if (demo) await measure("GET /api/formations/[id] (éditeur)", () => formationDetail.GET(req(`/api/formations/${demo.id}`, { cookie }), params({ id: demo.id }) as never));
await measure(`GET /api/live/${code} (public)`, () => live.GET(req(`/api/live/${code}`), params({ code }) as never));

const r = await join.POST(
  new NextRequest(`http://localhost/api/live/${code}/join`, {
    method: "POST",
    body: JSON.stringify({ nom: "Mesure perf (temporaire)" }),
  }),
  params({ code }) as never,
);
const { token } = await r.json();
if (token) {
  await measure(`GET /api/live/${code} (participant)`, () =>
    live.GET(req(`/api/live/${code}`, { "x-participant-token": token }), params({ code }) as never),
  );
  await measure(`GET /api/live/${code}/resultats`, () =>
    resultatsRoute.GET(req(`/api/live/${code}/resultats`, { "x-participant-token": token }), params({ code }) as never),
  );
  const p = await prisma.participants.findFirst({ where: { nom: "Mesure perf (temporaire)" } });
  if (p) await prisma.$executeRaw`SELECT fn_supprimer_participant(${p.id}::uuid)`;
} else {
  console.log("Participant de test non créé :", r.status);
}

await prisma.$disconnect();
