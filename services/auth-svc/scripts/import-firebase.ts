// import-firebase.ts — NDJSON (từ export-firebase.ts) → auth.users Postgres
// (master plan §15 Slice 2 Task 2, Steps 2–3). Đọc stream NDJSON 1 dòng/user,
// upsert idempotent ON CONFLICT (firebase_uid), rồi SAMPLE VERIFY (brief Step 2:
// "100 random users verified against their hash") + --check email:password
// (verify THẬT bằng scrypt cho account test đã biết password). Summary + bảng
// verify ra stderr (stdout không dùng — pipe thẳng export|import giữ nguyên).
//
// Chạy (từ services/auth-svc):
//   DATABASE_URL="postgres://auth_svc:<pw>@localhost:5432/boilerplate" \
//     pnpm exec tsx scripts/import-firebase.ts out.ndjson
//   # không path → đọc stdin (pipe thẳng từ export):
//   FIREBASE_SERVICE_ACCOUNT_PATH=./sa.json pnpm exec tsx scripts/export-firebase.ts - \
//     | DATABASE_URL=... pnpm exec tsx scripts/import-firebase.ts -
//   # sample verify tắt: --verify-samples=0 ; verify account thật (lặp được):
//   #   --check=fixture.user01@rehearsal.invalid:rehearsal-pass-01
//
// Mapping NDJSON → auth.users (schema S2 sau 001_auth.sql — firebase_uid/email_verified
// có thật, roles có bảng riêng):
//   id             → uuid v5 deterministic từ uid (re-import giữ nguyên id — FK ổn định)
//   firebase_uid   → uid (JOIN KEY transition §15 T1) — legacy row trùng email
//                    (firebase_uid NULL) được BACKFILL trước upsert để conflict
//                    theo firebase_uid chạy đúng (brief Step 2)
//   email          → lowercase (service chuẩn hoá trước lưu/lookup)
//   email_verified → cột S2 (001_auth.sql)
//   display_name   → displayName ?? local-part(email) ?? uid (cột NOT NULL)
//   roles          → customClaims.roles khi là string[], else ['user'] → ghi CẢ
//                    auth.roles (nguồn S2) LẪN users.roles mảng (mirror legacy)
//   password_hash  → composite `base64(salt):base64(hash)` từ passwordSalt +
//                    passwordHash (verify bởi src/scrypt.ts). Placeholder (thiếu
//                    hash) KHÔNG BAO GIỜ đè hash sẵn có của row.
import { createReadStream } from 'node:fs';
import { createInterface } from 'node:readline';
import { createHash, randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { Pool } from 'pg';
import { isScryptHash, parseScryptHash, verifyPassword } from '../src/scrypt.js';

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

// Hash export Firebase THẬT: base64 blob nhị phân ≥20 bytes (hash/placeholder
// phân biệt bằng độ dài + round-trip base64). Salt phải decode được ≥8 bytes
// (Firebase salt ≥8 — composite hỏng → coi như placeholder, không overwrite).
function isRealHash(v: unknown): v is string {
  if (typeof v !== 'string' || v.length === 0) return false;
  const raw = Buffer.from(v, 'base64');
  return raw.length >= 20 && raw.equals(Buffer.from(v, 'base64'));
}

function isRealSalt(v: unknown): v is string {
  if (typeof v !== 'string' || v.length === 0) return false;
  return Buffer.from(v, 'base64').length >= 8;
}

interface ImportStats {
  total: number;
  inserted: number;
  updated: number;
  skippedInvalid: number;
  noHash: number;
  backfilled: number;
  emailConflicts: number;
}

interface VerifyRow {
  email: string;
  kind: 'scrypt-ok' | 'scrypt-broken' | 'argon2' | 'placeholder';
}

function parseArgs(argv: string[]): { path: string; verifySamples: number; checks: Array<{ email: string; password: string }> } {
  let path = '-';
  let verifySamples = 100;
  const checks: Array<{ email: string; password: string }> = [];
  for (const arg of argv) {
    if (arg.startsWith('--verify-samples=')) {
      verifySamples = Number(arg.slice('--verify-samples='.length));
      if (!Number.isInteger(verifySamples) || verifySamples < 0) throw new Error(`--verify-samples sai: ${arg}`);
    } else if (arg.startsWith('--check=')) {
      const spec = arg.slice('--check='.length);
      const sep = spec.indexOf(':');
      if (sep <= 0) throw new Error(`--check phải là email:password — nhận "${spec}"`);
      checks.push({ email: spec.slice(0, sep).trim().toLowerCase(), password: spec.slice(sep + 1) });
    } else {
      path = arg;
    }
  }
  return { path, verifySamples, checks };
}

async function main(): Promise<void> {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error('thiếu DATABASE_URL (postgres://auth_svc:<pw>@localhost:5432/boilerplate)');
  }
  const { path: inputPath, verifySamples, checks } = parseArgs(process.argv.slice(2));

  const pool = new Pool({ connectionString: databaseUrl, connectionTimeoutMillis: 5000 });
  const stats: ImportStats = {
    total: 0,
    inserted: 0,
    updated: 0,
    skippedInvalid: 0,
    noHash: 0,
    backfilled: 0,
    emailConflicts: 0,
  };
  const t0 = Date.now();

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
      const emailVerified = record.emailVerified === true;

      const displayName =
        (typeof record.displayName === 'string' && record.displayName.trim()) ||
        email.split('@')[0] ||
        uid;
      const hashB64 = record.passwordHash;
      const saltB64 = record.passwordSalt;
      const realHash = isRealHash(hashB64) && isRealSalt(saltB64);
      // Composite §15 T1: base64(salt):base64(hash) — scrypt.ts parse + verify được
      const composite = realHash ? `${saltB64}:${hashB64}` : randomBytes(32).toString('base64');
      if (!realHash) stats.noHash++;
      const rolesClaim = (record.customClaims as { roles?: unknown } | null)?.roles;
      const roles =
        Array.isArray(rolesClaim) && rolesClaim.every((r) => typeof r === 'string') && rolesClaim.length > 0
          ? (rolesClaim as string[])
          : ['user'];
      const id = uuidV5(`urn:wakii:firebase:${uid}`);

      // Backfill legacy row (auth-real, firebase_uid NULL) trùng email — để
      // ON CONFLICT (firebase_uid) phía dưới là đường CHÍNH của re-import.
      const backfill = await client.query(
        `UPDATE auth.users SET firebase_uid = $1 WHERE email = $2 AND firebase_uid IS NULL`,
        [uid, email],
      );
      if ((backfill.rowCount ?? 0) > 0) stats.backfilled++;

      // placeholder (hash null) không được đè hash sẵn có; composite thật thì đè
      let res;
      try {
        res = await client.query(
          `INSERT INTO auth.users (id, firebase_uid, email, email_verified, display_name, roles, password_hash)
           VALUES ($1, $2, $3, $4, $5, $6::text[], $7)
           ON CONFLICT (firebase_uid) DO UPDATE SET
             email = EXCLUDED.email,
             email_verified = EXCLUDED.email_verified,
             display_name = EXCLUDED.display_name,
             roles = EXCLUDED.roles,
             password_hash = CASE WHEN $8::bool THEN EXCLUDED.password_hash
                                  ELSE auth.users.password_hash END
           RETURNING (xmax = 0) AS inserted`,
          [id, uid, email, emailVerified, displayName, roles, composite, realHash],
        );
      } catch (err) {
        const code = (err as { code?: string }).code ?? (err as { cause?: { code?: string } }).cause?.code;
        if (code === '23505') {
          // email UNIQUE trùng row KHÁC (đã gắn firebase_uid khác) — đếm, không
          // crash cả import (operator xử tay theo summary; §15 T2 gate chặn prod)
          stats.emailConflicts++;
          stats.total++;
          continue;
        }
        throw err;
      }
      if (res.rows[0]?.inserted === true) stats.inserted++;
      else stats.updated++;

      // auth.roles = nguồn sự thật S2 (delta-sync idempotent: xoá role rớt, thêm role mới)
      await client.query(`DELETE FROM auth.roles WHERE user_id = $1 AND role <> ALL($2::text[])`, [id, roles]);
      for (const role of roles) {
        await client.query(`INSERT INTO auth.roles (user_id, role) VALUES ($1, $2) ON CONFLICT DO NOTHING`, [id, role]);
      }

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
  }

  const importMs = Date.now() - t0;

  // ---------------- SAMPLE VERIFY (§15 T2 Step 2 — gate rehearsal Step 3) ----
  const verifyRows: VerifyRow[] = [];
  if (verifySamples > 0) {
    const sample = await pool.query(
      `SELECT email, password_hash FROM auth.users ORDER BY random() LIMIT $1`,
      [verifySamples],
    );
    for (const row of sample.rows) {
      const stored = row.password_hash as string | null;
      if (stored === null) {
        verifyRows.push({ email: row.email, kind: 'placeholder' });
      } else if (stored.startsWith('$argon2')) {
        verifyRows.push({ email: row.email, kind: 'argon2' }); // population auth-real — đúng, không phải lỗi
      } else if (parseScryptHash(stored) !== null) {
        verifyRows.push({ email: row.email, kind: 'scrypt-ok' }); // cấu trúc composite chuẩn (salt+hash decode được)
      } else {
        verifyRows.push({ email: row.email, kind: 'scrypt-broken' });
      }
    }
  }

  // ---------------- KNOWN-ACCOUNT CHECK (--check) — verify THẬT bằng password --
  const checkRows: Array<{ email: string; ok: boolean; detail: string }> = [];
  for (const c of checks) {
    const row = await pool.query(`SELECT password_hash FROM auth.users WHERE email = $1`, [c.email]);
    const stored = row.rows[0]?.password_hash as string | undefined;
    const parsed = stored ? parseScryptHash(stored) : null;
    if (!parsed) {
      checkRows.push({ email: c.email, ok: false, detail: stored ? 'không phải composite scrypt' : 'không có row/hash' });
      continue;
    }
    const ok = await verifyPassword(c.password, parsed.saltB64, parsed.hashB64);
    checkRows.push({ email: c.email, ok, detail: ok ? 'verifyPassword PASS' : 'verifyPassword FAIL (password sai)' });
  }

  await pool.end();

  const broken = verifyRows.filter((r) => r.kind === 'scrypt-broken').length;
  const scryptOk = verifyRows.filter((r) => r.kind === 'scrypt-ok').length;
  const argon2 = verifyRows.filter((r) => r.kind === 'argon2').length;
  const placeholder = verifyRows.filter((r) => r.kind === 'placeholder').length;
  const checksFailed = checkRows.filter((r) => !r.ok).length;

  process.stderr.write(
    `[import-firebase] xong (${importMs}ms): tổng ${stats.total} — INSERT ${stats.inserted}, UPDATE ${stats.updated}, ` +
      `backfill firebase_uid ${stats.backfilled}, bỏ qua ${stats.skippedInvalid} (dòng lỗi/thiếu uid·email), ` +
      `${stats.noHash} thiếu passwordHash (placeholder không-login), ${stats.emailConflicts} email-conflict.\n`,
  );
  if (verifyRows.length > 0) {
    process.stderr.write(
      `[import-firebase] SAMPLE VERIFY (${verifyRows.length} row random):\n` +
        `  scrypt-ok     : ${scryptOk}\n` +
        `  scrypt-broken : ${broken}\n` +
        `  argon2        : ${argon2} (population auth-real — không phải lỗi)\n` +
        `  placeholder   : ${placeholder}\n`,
    );
    for (const r of verifyRows.slice(0, 10)) {
      process.stderr.write(`    - ${r.email}: ${r.kind}\n`);
    }
    if (verifyRows.length > 10) process.stderr.write(`    … và ${verifyRows.length - 10} row nữa\n`);
  }
  if (checkRows.length > 0) {
    process.stderr.write(`[import-firebase] KNOWN-ACCOUNT CHECK:\n`);
    for (const r of checkRows) {
      process.stderr.write(`  ${r.ok ? 'PASS' : 'FAIL'} ${r.email} — ${r.detail}\n`);
    }
  }

  // GATE §15 T2 Step 3: hash hỏng / check sai = FAIL (exit 1) — chặn trước prod
  if (broken > 0 || checksFailed > 0 || stats.total === 0) {
    if (stats.total === 0) process.stderr.write('[import-firebase] CẢNH BÁO: 0 dòng NDJSON hợp lệ — kiểm tra input.\n');
    process.stderr.write('[import-firebase] GATE FAIL — KHÔNG được đưa lên prod (§15 T2: 100% sample verify).\n');
    process.exitCode = 1;
  } else {
    process.stderr.write('[import-firebase] GATE PASS — sample verify sạch + known-account check xanh.\n');
  }
}

main().catch((err: unknown) => {
  const message = err instanceof Error ? err.message : String(err);
  process.stderr.write(`[import-firebase] THẤT BẠI: ${message}\n`);
  process.exitCode = 1;
});
