// client.ts — pg Pool + drizzle instance (DATABASE_URL). Port pattern content-svc
// (services/content-svc/src/db/client.ts) — max 10 connection (pgbouncer-safe khi
// compose ghép vào), fail nhanh thay vì treo boot khi postgres chưa lên.
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

export interface Db {
  pool: Pool;
  db: NodePgDatabase;
}

export function createDb(databaseUrl: string): Db {
  const pool = new Pool({
    connectionString: databaseUrl,
    max: 10,
    connectionTimeoutMillis: 5000,
  });
  return { pool, db: drizzle(pool) };
}

export async function closeDb(db: Db): Promise<void> {
  await db.pool.end();
}
