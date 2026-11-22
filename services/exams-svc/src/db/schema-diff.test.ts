// schema-diff.test.ts — EXIT CRITERION T4: migration (db/migrations/001_exams.sql)
// sinh đúng canonical DDL contracts/db/exams-schema.sql (diff = 0) — pattern SF-2
// (node-svc). So sánh cấu trúc sau chuẩn hoá (bỏ comment/collapse whitespace/
// bỏ IF NOT EXISTS — cosmetic). exams.outbox là node-internal infra → whitelist
// migration-only (mirror pattern tasks.outbox của node-svc).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const CANONICAL = resolve(here, '../../../../contracts/db/exams-schema.sql');
const MIGRATIONS = resolve(here, './migrations/001_exams.sql');

/** Chuẩn hoá SQL so sánh: bỏ comment-line + comment-block, collapse whitespace,
 *  bỏ IF NOT EXISTS, bỏ dấu ; cuối. */
function normalize(sql: string): string {
  return sql
    .replace(/\r/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n')
    .filter((l) => !l.trimStart().startsWith('--'))
    .join('\n')
    .replace(/\s+/g, ' ')
    .replace(/IF NOT EXISTS /gi, '')
    .replace(/ ;/g, ';')
    .trim();
}

/** Tách statement theo `;` (đủ dùng — không có `;` trong string literal DDL). */
function statements(sql: string): string[] {
  return normalize(sql)
    .split(';')
    .map((s) => s.trim())
    .filter(Boolean);
}

const canonical = statements(readFileSync(CANONICAL, 'utf8'));
const migration = statements(readFileSync(MIGRATIONS, 'utf8'));

// outbox (node-internal infra) + index partial của nó — chỉ ở migration
const MIGRATION_ONLY = /^create .*outbox/i;
const isWhitelisted = (stmt: string): boolean => MIGRATION_ONLY.test(stmt);

describe('schema-diff — migration ↔ canonical DDL (contracts/db/exams-schema.sql)', () => {
  const canonicalSet = canonical.filter((s) => !isWhitelisted(s));
  const migrationSet = migration.filter((s) => !isWhitelisted(s));

  it('mọi statement canonical đều có trong migration (không thiếu)', () => {
    for (const stmt of canonicalSet) {
      expect(migrationSet).toContain(stmt);
    }
  });

  it('mọi statement migration (trừ outbox whitelist) đều có trong canonical (không thêm)', () => {
    for (const stmt of migrationSet) {
      expect(canonicalSet).toContain(stmt);
    }
  });

  it('canonical đúng nhóm DDL: schema + 2 bảng partitioned + partitions + registry + indexes + results', () => {
    const tables = canonicalSet.filter((s) => /^create table/i.test(s));
    // attempts + idempotency_keys + attempts_2026_10 + attempts_2026_11
    // + answers + answers_2026_10 + answers_2026_11 + results
    expect(tables).toHaveLength(8);
    expect(tables.filter((t) => t.includes('PARTITION BY RANGE'))).toHaveLength(2); // attempts + answers
    expect(tables.filter((t) => /PARTITION OF exams\.attempts/.test(t))).toHaveLength(2);
    expect(tables.filter((t) => /PARTITION OF exams\.answers/.test(t))).toHaveLength(2);
  });

  it('attempts partitioned theo started_at + unique idempotency_key + submission_id (§3.5 handle)', () => {
    const attemptsStmt = canonicalSet.find((s) => /create table exams\.attempts \(/i.test(s));
    expect(attemptsStmt).toBeDefined();
    expect(attemptsStmt).toContain('PARTITION BY RANGE (started_at)');
    expect(attemptsStmt).toContain('idempotency_key uuid NOT NULL');
    expect(attemptsStmt).toContain('submission_id uuid');
    expect(attemptsStmt).toContain("CHECK (status IN ('open', 'pending', 'partial', 'scored'))");
  });

  it('migration CÓ exams.outbox (transactional outbox — conventions/09 rule 2)', () => {
    const outbox = migration.find((s) => /create table exams\.outbox \(/i.test(s));
    expect(outbox).toBeDefined();
    expect(outbox).toContain('published_at timestamptz');
  });
});
