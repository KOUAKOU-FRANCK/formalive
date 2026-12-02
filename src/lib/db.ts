import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

/**
 * Connexion PostgreSQL via le pilote `pg` (adaptateur Prisma).
 *
 * Pourquoi : avec le pooler Supabase, le mode `pgbouncer=true` du moteur Prisma
 * enveloppe chaque requête dans BEGIN / DEALLOCATE ALL / … / COMMIT, soit
 * 5 allers-retours réseau par requête (~650 ms au lieu de ~130 ms mesurés).
 * Le pilote `pg` n'en fait qu'un et reste compatible avec le mode transaction.
 */
function connectionString() {
  const raw = process.env.DATABASE_URL;
  if (!raw) throw new Error("DATABASE_URL manquant");
  const url = new URL(raw);
  // Paramètres propres au moteur Prisma, inconnus du pilote pg
  for (const p of ["pgbouncer", "connection_limit", "pool_timeout", "connect_timeout", "socket_timeout", "max_idle_connection_lifetime"]) {
    url.searchParams.delete(p);
  }
  return url;
}

function createClient() {
  const url = connectionString();
  const local = ["localhost", "127.0.0.1"].includes(url.hostname);
  const adapter = new PrismaPg({
    connectionString: url.toString(),
    // Plusieurs connexions pour exécuter réellement les requêtes en parallèle
    max: Number(process.env.DB_POOL_MAX) || (local ? 1 : 5),
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
    // Supabase : connexion chiffrée (certificat du pooler non présent dans le magasin de Node)
    ssl: local || url.searchParams.get("sslmode") === "disable" ? false : { rejectUnauthorized: false },
  });
  return new PrismaClient({ adapter });
}

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma = globalForPrisma.prisma ?? createClient();

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;
