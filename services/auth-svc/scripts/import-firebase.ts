// import-firebase.ts — NDJSON (từ export-firebase.ts) → auth.users Postgres
// (master plan §15 Slice 2 Task 2, Step 2). Đọc stream NDJSON 1 user/l dòng,
// upsert idempotent, summary ra stderr (stdout không dùng — pattern như export).
//
// Chạy (từ services/auth-svc):
//   DATABASE_URL="postgres://auth_svc:<pw>@localhost:5432/boilerplate" \
//     pnpm exec tsx scripts/import-firebase.ts out.ndjson
//   # không path → đọc NDJSON từ stdin (pipe thẳng từ export):
//   FIREBASE_SERVICE_ACCOUNT_PATH=./sa.json pnpm exec tsx scripts/export-firebase.ts - \
//     | DATABASE_URL=... pnpm exec tsx scripts/import-firebase.ts -
//
// Mapping NDJSON → auth.users (schema.ts — bảng THẬT của epic auth-real, KHÔNG phải
// sketch master-plan Task 1: bảng này KHÔNG có cột firebase_uid/email_verified):
//   id            → uuid v5 deterministic từ uid (re-import giữ nguyên id — FK ổn định)
//   email         → lowercase (service chuẩn hoá ở route trước khi lưu/lookup — schema.ts:13)
//   display_name  → displayName ?? local-part(email) ?? uid  (cột NOT NULL)
//   roles         → customClaims.roles khi là string[], else default '{user}'
//   password_hash → blob scrypt Firebase NHƯ NGUYÊN (TEXT NOT NULL nhận được; verify
//                   scrypt là task riêng — login argon2 hiện tại sẽ từ chối → an toàn).
//                   null hash → placeholder random (không ai biết → không login được) + đếm.
//   email_verified→ BỎ QUA — bảng không có cột (schema.ts); ghi nhận trong summary.
//   created_at    → defaultNow() (export không mang metadata thời gian).
//
// Upsert key = EMAIL (unique index users_email_unique) — schema thật không có
// firebase_uid để conflict theo (follow-up thêm cột thuộc story auth riêng).
// password_hash chỉ bị overwrite khi bản ghi NẠP VÀO có hash THẬT — placeholder
// không bao giờ hạ hash sẵn có của row (VD user seed argon2).
import { createReadStream } from 'node:fs';
import { createInterface } from 'node:readline';
import { createHash, randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { Pool } from 'pg';

// uuid v5 (RFC 4122) từ uid — sha1, không thêm dependency
const UUID_NS = '6ba7b811-9dad-11d1-80b4-00c04fd430c8'; // DNS namespace chuẩn
function uuidV5(name: string): string {
  const ns = UUID_NS.replace(/-/g, '');
  const hash = createHash('sha1')
    .update(Buffer.from(ns, 'hex'))
    .update(name)
    .digest();
  hash[6] = (hash[6] & 0x0f) | 0x50; // version 5
  hash[8] = (hash[8] & 0x3f) | 0x80; // variant RFC 4122
  const hex = hash.subarray(0, 16).toString('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

// Firebase scrypt export hash: base64 blob nhị phân (hash+salt+separator) — đủ để
// nhận diện "hash thật" so với placeholder do chính script này sinh ra.
function isRealHash(v: unknown): v is string {
  if (typeof v !== 'string' || v.length === 0) return false;
  const raw = Buffer.from(v, 'base64');
  return raw.length >= 20 && raw.equals(Buffer.from(v, 'base64')); // base64 hợp lệ + đủ dài
}

interface ImportStats {
  total: number;
  inserted: number;
  updated: number;
  skippedInvalid: number;
  noHash: number;
  emailVerifiedTrue: number;
}

function pickRoles(customClaims: unknown): string[] {
  const roles = (customClaims as { roles?: unknown } | null)?.roles;
  if (Array.isArray(roles) && roles.every((r) => typeof r === 'string') && roles.length > 0) {
    return roles as string[];
  }
  return ['user'];
}

async function main(): Promise<void> {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error('thiếu DATABASE_URL (postgres://auth_svc:<pw>@localhost:5432/boilerplate)');
  }
  const inputPath = process.argv[2] ?? process.env.IMPORT_INPUT_PATH ?? '-';

  const pool = new Pool({ connectionString: databaseUrl, connectionTimeoutMillis: 5000 });
  const stats: ImportStats = {
    total: 0,
    inserted: 0,
    updated: 0,
    skippedInvalid: 0,
    noHash: 0,
    emailVerifiedTrue: 0,
  };

  // 1 tx cho cả import — all-or-nothing (one-time migration, scale dev là nhỏ)
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const stream =
      inputPath === '-' ? process.stdin : createReadStream(inputPath, { encoding: 'utf8' });
    const rl = createInterface({ input: stream, crlfDelay: Infinity });

    for await (const line of rl) {
      const trimmed = line.trim();
      if (trimmed.length === 0) continue;
      let record: Record<string, unknown>;
      try {
        record = JSON.parse(trimmed) as Record<string, unknown>;
      } catch {
        stats.skippedInvalid++;
        continue;
      }
      const uid = typeof record.uid === 'string' ? record.uid : '';
      const email = typeof record.email === 'string' ? record.email.trim().toLowerCase() : '';
      if (uid === '' || !email.includes('@')) {
        stats.skippedInvalid++;
        continue;
      }
      if (record.emailVerified === true) stats.emailVerifiedTrue++;

      const displayName =
        (typeof record.displayName === 'string' && record.displayName.trim()) ||
        email.split('@')[0] ||
        uid;
      const realHash = isRealHash(record.passwordHash);
      const passwordHash = realHash
        ? (record.passwordHash as string)
        : randomBytes(32).toString('base64'); // không ai biết → không login được
      if (!realHash) stats.noHash++;
      const roles = pickRoles(record.customClaims);
      const id = uuidV5(`urn:wakii:firebase:${uid}`);

      // placeholder (hash null) không được đè hash sẵn có; hash thật thì đè
      const res = await client.query(
        `INSERT INTO auth.users (id, email, display_name, roles, password_hash)
         VALUES ($1, $2, $3, $4::text[], $5)
         ON CONFLICT (email) DO UPDATE SET
           display_name = EXCLUDED.display_name,
           roles = EXCLUDED.roles,
           password_hash = CASE WHEN $6::bool THEN EXCLUDED.password_hash
                                ELSE auth.users.password_hash END
         RETURNING (xmax = 0) AS inserted`,
        [id, email, displayName, roles, passwordHash, realHash],
      );
      if (res.rows[0]?.inserted === true) stats.inserted++;
      else stats.updated++;
      stats.total++;
      if (stats.total % 1000 === 0) {
        process.stderr.write(`[import-firebase] đã nạp ${stats.total} users…\n`);
      }
    }

    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
    await pool.end();
  }

  process.stderr.write(
    `[import-firebase] xong: tổng ${stats.total} — INSERT ${stats.inserted}, UPDATE ` +
      `${stats.updated}, bỏ qua ${stats.skippedInvalid} (dòng lỗi/thiếu uid·email), ` +
      `${stats.noHash} thiếu passwordHash (placeholder không-login), ` +
      `${stats.emailVerifiedTrue} emailVerified=true (bỏ qua — bảng không có cột).\n`,
  );
  const failed = stats.total === 0;
  if (failed) {
    process.stderr.write('[import-firebase] CẢNH BÁO: 0 dòng NDJSON hợp lệ — kiểm tra input.\n');
    process.exitCode = 1;
  }
}

main().catch((err: unknown) => {
  const message = err instanceof Error ? err.message : String(err);
  process.stderr.write(`[import-firebase] THẤT BẠI: ${message}\n`);
  process.exitCode = 1;
});
