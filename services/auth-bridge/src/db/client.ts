// client.ts — pg Pool + drizzle instance (mirror auth-svc db/client.ts).
// Role auth_bridge: chỉ SELECT/INSERT/UPDATE trên schema `auth` (init script
// 02-auth-bridge.sh — default privileges FOR ROLE auth_svc). KHÔNG chạy
// migration — schema `auth` thuộc auth-svc (bridge KHÔNG bao giờ DDL).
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
    // fail nhanh thay vì treo boot khi postgres chưa lên
    connectionTimeoutMillis: 5000,
  });
  return { pool, db: drizzle(pool) };
}

export async function closeDb(db: Db): Promise<void> {
  await db.pool.end();
}
