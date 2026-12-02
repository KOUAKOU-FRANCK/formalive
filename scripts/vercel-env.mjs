// Envoie les variables d'environnement de production à Vercel, à partir du .env local.
// Les valeurs ne sont jamais affichées. Une nouvelle clé AUTH_SECRET est générée pour la production.
// Usage : node scripts/vercel-env.mjs
import fs from "node:fs";
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";

const env = Object.fromEntries(
  fs
    .readFileSync(".env", "utf8")
    .split(/\r?\n/)
    .filter((l) => /^[A-Z_][A-Z0-9_]*=/.test(l))
    .map((l) => {
      const i = l.indexOf("=");
      return [l.slice(0, i), l.slice(i + 1).trim().replace(/^"(.*)"$/, "$1")];
    }),
);

const vars = {
  DATABASE_URL: env.DATABASE_URL, // pooler Supabase, mode transaction (6543)
  DIRECT_URL: env.DIRECT_URL, // pooler Supabase, mode session (5432)
  AUTH_SECRET: crypto.randomBytes(32).toString("hex"), // propre à la production
  NEXT_PUBLIC_SUPABASE_URL: env.NEXT_PUBLIC_SUPABASE_URL,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  SUPABASE_SECRET_KEY: env.SUPABASE_SECRET_KEY,
  GEMINI_API_KEY: env.GEMINI_API_KEY,
  ANTHROPIC_API_KEY: env.ANTHROPIC_API_KEY,
};

const isWin = process.platform === "win32";
for (const [name, value] of Object.entries(vars)) {
  if (!value) {
    console.log(`- ${name} : vide dans .env, ignorée`);
    continue;
  }
  if (name === "DATABASE_URL" && /localhost/.test(value)) {
    console.log(`! ${name} pointe vers la base locale : à corriger dans .env avant de déployer`);
    process.exitCode = 1;
    continue;
  }
  // Supprime l'ancienne valeur éventuelle, puis ajoute la nouvelle (valeur transmise par l'entrée standard)
  spawnSync(isWin ? "npx.cmd" : "npx", ["vercel", "env", "rm", name, "production", "--yes"], { stdio: "ignore", shell: isWin });
  const r = spawnSync(isWin ? "npx.cmd" : "npx", ["vercel", "env", "add", name, "production"], {
    input: value,
    encoding: "utf8",
    shell: isWin,
  });
  console.log(r.status === 0 ? `✓ ${name}` : `✗ ${name} : ${(r.stderr || r.stdout || "").trim().split("\n").pop()}`);
  if (r.status !== 0) process.exitCode = 1;
}
