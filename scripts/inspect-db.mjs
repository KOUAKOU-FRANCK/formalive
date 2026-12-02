// État de la base : tables (lignes, RLS), vues, droits de l'API publique, comptes.
import fs from "node:fs";
import pg from "pg";

const url = fs.readFileSync(".env", "utf8").match(/^DIRECT_URL="(.*)"$/m)[1];
const c = new pg.Client({ connectionString: url, ssl: { rejectUnauthorized: false } });
await c.connect();
const q = async (sql) => (await c.query(sql)).rows;

const tables = await q(`select c.relname t, c.relrowsecurity rls, c.reltuples::bigint est
  from pg_class c join pg_namespace n on n.oid=c.relnamespace
  where n.nspname='public' and c.relkind='r' order by 1`);
for (const t of tables) {
  const [{ n }] = await q(`select count(*)::int n from public."${t.t}"`);
  t.lignes = n;
  delete t.est;
}
console.table(tables);
console.log("Vues :", (await q(`select viewname from pg_views where schemaname='public' order by 1`)).map((r) => r.viewname).join(", "));
console.log("Fonctions :", (await q(`select proname from pg_proc p join pg_namespace n on n.oid=p.pronamespace where nspname='public' order by 1`)).map((r) => r.proname).join(", "));
console.log("Droits anon :", (await q(`select count(*)::int n from information_schema.role_table_grants where grantee='anon' and table_schema='public'`))[0].n);
console.log("Comptes :", await q(`select email, role, actif, left(mot_de_passe_hash, 4) h from utilisateurs`).catch((e) => e.message));
await c.end();
