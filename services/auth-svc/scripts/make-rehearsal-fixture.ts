// make-rehearsal-fixture.ts — sinh fixture rehearsal S2 (master plan §15 T2 Step 3:
// "login smoke with 10 test accounts"). 10 user @rehearsal.invalid với hash scrypt
// THẬT theo spec Firebase (passwordHash + passwordSalt base64 RIÊNG — đúng shape
// export-firebase.ts phát ra) → pipeline export→import→sample-verify→login smoke
// chạy trọn vẹn KHÔNG cần credential Firebase thật (CHỜ-BẠN #2, goal-state).
//
// DETERMINISTIC: salt băm từ 'fixture-salt-<n>' (sha256, 16 bytes đầu) — chạy lại
// ra fixture GIỐNG HỆT (diff review sạch, re-rehearsal idempotent). Password của
// 10 account là GIÁ TRỊ TEST CÔNG KHAI (user synthetic, không phải secret) —
// liệt kê trong docs/runbooks/s2-auth-rehearsal.md; gitleaks allowlist theo PATH
// (.gitleaks.toml — fixture *.ndjson).
//
// Chạy (từ services/auth-svc):
//   pnpm exec tsx scripts/make-rehearsal-fixture.ts > scripts/fixtures/firebase-export-fixture.ndjson
//   # hoặc: pnpm exec tsx scripts/make-rehearsal-fixture.ts <output.ndjson>
import { createHash, scryptSync } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { SCRYPT_PARAMS, SALT_SEPARATOR_B64 } from '../src/scrypt.js';

const USERS = Array.from({ length: 10 }, (_, i) => {
  const n = i + 1;
  const nn = String(n).padStart(2, '0');
  const roles = n === 10 ? ['teacher', 'admin'] : n % 3 === 0 ? ['teacher'] : ['user'];
  return {
    uid: `fixtureUid${nn}`,
    email: `fixture.user${nn}@rehearsal.invalid`,
    emailVerified: n % 2 === 1,
    displayName: `Fixture User ${nn}`,
    password: `rehearsal-pass-${nn}`,
    roles,
  };
});

function line(u: (typeof USERS)[number]): string {
  const salt = createHash('sha256').update(`fixture-salt-${u.uid}`).digest().subarray(0, 16);
  const separator = Buffer.from(SALT_SEPARATOR_B64, 'base64');
  const derived = scryptSync(u.password, Buffer.concat([salt, separator]), SCRYPT_PARAMS.KEYLEN, {
    N: SCRYPT_PARAMS.N,
    r: SCRYPT_PARAMS.r,
    p: SCRYPT_PARAMS.p,
    maxmem: SCRYPT_PARAMS.MAXMEM,
  });
  // Shape export Firebase: 2 field base64 RIÊNG, đúng thứ tự 7 field của export-firebase.ts
  return JSON.stringify({
    uid: u.uid,
    email: u.email,
    emailVerified: u.emailVerified,
    displayName: u.displayName,
    passwordHash: derived.toString('base64'),
    passwordSalt: salt.toString('base64'),
    customClaims: { roles: u.roles },
  });
}

const out = process.argv[2];
const ndjson = USERS.map(line).join('\n') + '\n';
if (out && out !== '-') {
  writeFileSync(out, ndjson, 'utf8');
  process.stderr.write(`[make-rehearsal-fixture] ${USERS.length} users → ${out}\n`);
} else {
  process.stdout.write(ndjson);
}
