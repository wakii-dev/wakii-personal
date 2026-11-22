// scrypt.ts — verify password hash định dạng Firebase (master plan §15 Slice 2
// Task 1, Step 2). Firebase Auth dùng scrypt với bộ tham số cố định + một salt
// separator toàn cục ('Bw==') nối vào SAU salt người dùng trước khi derive —
// đúng thuật toán này = hash export từ Firebase verify được KHÔNG cần re-hash.
//
// Định dạng lưu `auth.users.password_hash`: composite `base64(salt):base64(hash)`
// (comment DDL §15 T1: "scrypt: base64(salt) || base64(derivedKey)") — export
// Firebase trả salt và hash là 2 cột riêng, import nối lại để 1 cột tự đủ.
import { randomBytes, scrypt, timingSafeEqual, type ScryptOptions } from 'node:crypto';

// Tham số GHIM theo Firebase — đổi = mọi hash migrated vỡ (scrypt.test.ts chặn).
export const SCRYPT_PARAMS = {
  N: 16384,
  r: 8,
  p: 1,
  KEYLEN: 32,
  MAXMEM: 64 * 1024 * 1024,
} as const;

// Firebase's salt separator — hằng toàn cục của Firebase Auth (không phải secret).
export const SALT_SEPARATOR_B64 = 'Bw==';

// promisify(scrypt) không mang overload có options trong @types/node — wrapper
// tường minh giữ đúng signature (password, salt, keylen, options).
function scryptAsync(password: string, salt: Buffer, keylen: number, options: ScryptOptions): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, keylen, options, (err, derivedKey) => (err ? reject(err) : resolve(derivedKey)));
  });
}

/** Verify `password` với (salt, hash) base64 riêng — dạng thô của Firebase export. */
export async function verifyPassword(password: string, saltB64: string, hashB64: string): Promise<boolean> {
  const salt = Buffer.from(saltB64, 'base64');
  const expected = Buffer.from(hashB64, 'base64');
  const derived = (await scryptAsync(password, Buffer.concat([salt, Buffer.from(SALT_SEPARATOR_B64, 'base64')]), expected.length, {
    N: SCRYPT_PARAMS.N,
    r: SCRYPT_PARAMS.r,
    p: SCRYPT_PARAMS.p,
    maxmem: SCRYPT_PARAMS.MAXMEM,
  })) as Buffer;
  return derived.length === expected.length && timingSafeEqual(derived, expected);
}

const BASE64_RE = /^[A-Za-z0-9+/=]+$/;

/**
 * Parse composite `base64(salt):base64(hash)` từ `auth.users.password_hash`.
 * Trả null khi KHÔNG phải định dạng scrypt composite (argon2 của epic auth-real
 * bắt đầu '$argon2', placeholder import, hash rỗng…) — caller dùng để chọn
 * thuật toán verify (dispatch argon2 vs scrypt) hoặc đếm sample verify.
 */
export function parseScryptHash(stored: string | null | undefined): { saltB64: string; hashB64: string } | null {
  if (!stored) return null;
  const sep = stored.indexOf(':');
  if (sep <= 0 || sep !== stored.lastIndexOf(':')) return null;
  const saltB64 = stored.slice(0, sep);
  const hashB64 = stored.slice(sep + 1);
  if (!BASE64_RE.test(saltB64) || !BASE64_RE.test(hashB64)) return null;
  // Salt decode được ≥8 bytes (Firebase salt ≥8) + hash ≥16 bytes — chặn chuỗi
  // base64 hợp lệ nhưng vô nghĩa ('' encode thành '=====' vẫn lọt regex).
  if (Buffer.from(saltB64, 'base64').length < 8) return null;
  if (Buffer.from(hashB64, 'base64').length < 16) return null;
  return { saltB64, hashB64 };
}

/** Không phải composite scrypt? (argon2 / placeholder / null) */
export function isScryptHash(stored: string | null | undefined): boolean {
  return parseScryptHash(stored) !== null;
}

/**
 * Sinh composite scrypt (salt 16 bytes random khi không truyền). Dùng bởi test,
 * fixture rehearsal và sample-verify — production register vẫn argon2 (epic
 * auth-real contract); S2 chỉ THÊM khả năng verify hash migrated.
 */
export async function hashPasswordScrypt(password: string, saltB64?: string): Promise<string> {
  const salt = saltB64 ? Buffer.from(saltB64, 'base64') : randomBytes(16);
  const derived = (await scryptAsync(password, Buffer.concat([salt, Buffer.from(SALT_SEPARATOR_B64, 'base64')]), SCRYPT_PARAMS.KEYLEN, {
    N: SCRYPT_PARAMS.N,
    r: SCRYPT_PARAMS.r,
    p: SCRYPT_PARAMS.p,
    maxmem: SCRYPT_PARAMS.MAXMEM,
  })) as Buffer;
  return `${salt.toString('base64')}:${derived.toString('base64')}`;
}
