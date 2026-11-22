// migrate.ts — SQL-file migration runner cho schema `exams`. Port pattern
// node-svc (services/node-svc/src/db/migrate.ts — lý do đủ ở đó): KHÔNG dùng
// drizzle migrator vì PgDialect.migrate phát `CREATE SCHEMA IF NOT EXISTS
// "<migrationsSchema>"` cần CREATE trên DATABASE. Runner này: thử CREATE SCHEMA
// (migration tự mang), chấp nhận khi schema đã tồn tại (tạo bởi init script ở
// compose sau này); tracking trong exams.migrations_history; statement parse
// đúng marker của drizzle-kit nên vẫn generate migration bằng drizzle-kit như
// thường.
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

export async function runMigrations(db: NodePgDatabase, migrationsFolder: string): Promise<string[]> {
  // Đảm bảo schema `exams` tồn tại TRƯỚC khi tạo history table (fresh DB —
  // ephemeral/test; compose: init script đã tạo → statement thành no-op).
  try {
    await db.execute(sql`create schema if not exists exams`);
  } catch (err) {
    const check = await db.execute(sql`select to_regnamespace('exams') is not null as ok`);
    if (!check.rows[0]?.ok) throw err;
  }
  await db.execute(
    sql`create table if not exists exams.migrations_history (name text primary key, applied_at timestamptz not null default now())`,
  );
  const applied = new Set<string>(
    (await db.execute(sql`select name from exams.migrations_history`)).rows.map(
      (r) => r.name as string,
    ),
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
      // strip comment-only block trước statement (pg không execute comment rời
      // trong extended protocol — drizzle execute truyền nguyên text)
      .map((s) => {
        const lines = s.split('\n').filter((l) => !l.trimStart().startsWith('--'));
        return lines.join('\n').trim();
      })
      .filter(Boolean);

    for (const stmt of statements) {
      if (/^create schema if not exists/i.test(stmt)) {
        // Role migration có thể không có CREATE trên database (schema do init
        // script tạo trước — compose). Thử chạy (setup mới); schema đã tồn tại
        // → chấp nhận, chưa tồn tại thật sự → rethrow (không nuốt lỗi).
        try {
          await db.execute(sql.raw(stmt));
        } catch (err) {
          const check = await db.execute(
            sql`select to_regnamespace('exams') is not null as ok`,
          );
          if (!check.rows[0]?.ok) throw err;
        }
        continue;
      }
      await db.execute(sql.raw(stmt));
    }

    await db.execute(sql`insert into exams.migrations_history (name) values (${file})`);
    ran.push(file);
  }
  return ran;
}
