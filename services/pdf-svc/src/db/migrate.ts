// migrate.ts — SQL-file migration runner (pattern node-svc src/db/migrate.ts, pg-native:
// pdf-svc dùng `pg` Pool trực tiếp chứ không drizzle). Chạy lúc boot trong server.ts
// TRƯỚC listen — CI boot-smoke thấy "migration chạy xong" qua readyz 200.
// Tracking trong pdf.migrations_history (role pdf_svc sở hữu — init script grant CREATE
// trên schema pdf). Statement parse đúng marker của drizzle-kit (`--> statement-breakpoint`)
// nên chuyển sang drizzle-kit generate sau này vẫn tương thích.
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import type { Pool } from 'pg';

const HISTORY_TABLE = 'pdf.migrations_history';

export async function runMigrations(pool: Pool, migrationsFolder: string): Promise<string[]> {
  await pool.query(
    `create table if not exists ${HISTORY_TABLE} (name text primary key, applied_at timestamptz not null default now())`,
  );
  const applied = new Set<string>(
    (await pool.query<{ name: string }>(`select name from ${HISTORY_TABLE}`)).rows.map((r) => r.name),
  );

  const files = readdirSync(migrationsFolder)
    .filter((f) => f.endsWith('.sql'))
    .sort();
  const ran: string[] = [];

  for (const file of files) {
    if (applied.has(file)) continue;
    const content = readFileSync(path.join(migrationsFolder, file), 'utf8');
    const statements = content
      .split('--> statement-breakpoint')
      .map((s) => s.trim())
      .filter(Boolean);

    for (const stmt of statements) {
      if (/^create schema if not exists/i.test(stmt)) {
        // Schema do init script tạo trước (compose fresh volume). Role migration
        // không có CREATE trên DATABASE → statement này permission denied dù
        // IF NOT EXISTS (PG check privilege trước existence notice). Thử chạy
        // (cho setup mới); schema đã tồn tại → chấp nhận, nếu chưa tồn tại
        // thật sự thì rethrow (không nuốt lỗi).
        try {
          await pool.query(stmt);
        } catch (err) {
          const check = await pool.query<{ ok: boolean }>(`select to_regnamespace('pdf') is not null as ok`);
          if (!check.rows[0]?.ok) throw err;
        }
        continue;
      }
      await pool.query(stmt);
    }

    await pool.query(`insert into ${HISTORY_TABLE} (name) values ($1)`, [file]);
    ran.push(file);
  }
  return ran;
}
