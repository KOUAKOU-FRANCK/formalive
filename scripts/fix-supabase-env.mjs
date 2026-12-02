// Corrige le .env Supabase : trouve l'hôte du pooler et encode le mot de passe.
// N'affiche jamais le mot de passe.
import fs from "node:fs";
import pg from "pg";

const REF = "wcbporzjlsqxcdowzdwd";
const env = fs.readFileSync(".env", "utf8");
const line = env.split(/\r?\n/).find((l) => l.startsWith("DATABASE_URL="));
const m = line && line.match(new RegExp(`postgres\\.${REF}:(.*)@([^@]+):6543/`));
if (!m) {
  console.log("DATABASE_URL introuvable ou mal formée");
  process.exit(1);
}
let raw = m[1];
const candidatesPw = [raw];
if (raw.startsWith("[") && raw.endsWith("]")) candidatesPw.unshift(raw.slice(1, -1));
// Si le mot de passe a déjà été encodé, on le décode pour l'essai
try {
  const dec = decodeURIComponent(raw);
  if (dec !== raw) candidatesPw.push(dec);
} catch {}

const regions = ["eu-central-1", "eu-west-1", "eu-west-2", "eu-west-3", "eu-central-2", "eu-north-1", "us-east-1"];
const hosts = regions.flatMap((r) => [`aws-0-${r}.pooler.supabase.com`, `aws-1-${r}.pooler.supabase.com`]);

let found = null;
let lastErr = "";
outer: for (const host of hosts) {
  for (const password of candidatesPw) {
    const c = new pg.Client({
      host, port: 5432, database: "postgres", user: `postgres.${REF}`, password,
      ssl: { rejectUnauthorized: false }, connectionTimeoutMillis: 8000,
    });
    try {
      await c.connect();
      const r = await c.query("select current_setting('server_version') v, (select count(*) from pg_tables where schemaname='public') n");
      await c.end();
      found = { host, password, version: r.rows[0].v, tables: Number(r.rows[0].n) };
      break outer;
    } catch (e) {
      lastErr = `${host}: ${e.message}`;
      try { await c.end(); } catch {}
      // « Tenant or user not found » = mauvaise région ; « password authentication failed » = bonne région, mauvais mot de passe
      if (/password authentication failed/i.test(e.message)) {
        console.log(`Hôte trouvé (${host}) mais mot de passe refusé`);
        continue;
      }
      if (!/tenant|not found|ENOTFOUND|timeout/i.test(e.message)) console.log(`${host}: ${e.message}`);
      break; // région suivante
    }
  }
}

if (!found) {
  console.log("Connexion impossible. Dernière erreur :", lastErr);
  process.exit(2);
}

const pw = encodeURIComponent(found.password);
const base = `postgresql://postgres.${REF}:${pw}@${found.host}`;
const out = env
  .replace(/^DATABASE_URL=.*$/m, `DATABASE_URL="${base}:6543/postgres?pgbouncer=true&connection_limit=1"`)
  .replace(/^DIRECT_URL=.*$/m, `DIRECT_URL="${base}:5432/postgres"`);
fs.writeFileSync(".env", out);
console.log(`Connecté : ${found.host} (PostgreSQL ${found.version}), ${found.tables} table(s) dans « public ». .env corrigé.`);
