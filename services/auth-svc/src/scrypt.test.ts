// scrypt.test.ts — verify Firebase-compatible (master plan §15 Slice 2 Task 1, Step 2).
//
// Known vector SINH TỪ SPEC Firebase scrypt (KHÔNG qua code impl — script độc lập
// chạy trước khi viết scrypt.ts): scrypt(password, salt || sep('Bw=='), 32,
// {N:16384, r:8, p:1, maxmem:64MB}). Vector ghim ở đây chống trôi tham số:
// sửa N/r/p/thứ tự concat ở impl → test đỏ ngay.
// Runbook rehearsal (docs/runbooks/s2-auth-rehearsal.md) có bước spot-check
// thêm với 1 hash export THẬT từ Firebase account khi có credential.
import { scryptSync } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { SCRYPT_PARAMS, hashPasswordScrypt, parseScryptHash, verifyPassword } from './scrypt.js';

const SALT_B64 = 'MTIzNDU2Nzg5MGFiY2RlZg=='; // bytes của '1234567890abcdef' (16)
const PASSWORD = 'demo-password';
// pinned vector — sinh từ spec (xem comment đầu file)
const HASH_B64 = 'GLe7m93mTr6VQY9aejN0B5KGsGU2gm4NAqhuHdlh2As=';

describe('verifyPassword — Firebase-compatible scrypt (§15 T1 Step 2)', () => {
  it('nhận known-vector ghim theo spec (password + salt + hash thật)', async () => {
    await expect(verifyPassword(PASSWORD, SALT_B64, HASH_B64)).resolves.toBe(true);
  });

  it('từ chối password sai (timing-safe compare, không throw)', async () => {
    await expect(verifyPassword('demo-password-wrong', SALT_B64, HASH_B64)).resolves.toBe(false);
  });

  it('nhận hash tự sinh bằng scryptSync THÔ theo spec Firebase (salt || separator)', async () => {
    const salt = Buffer.from('0123456789abcdef');
    const derived = scryptSync('another-pass-42', Buffer.concat([salt, Buffer.from('Bw==', 'base64')]), 32, {
      N: SCRYPT_PARAMS.N,
      r: SCRYPT_PARAMS.r,
      p: SCRYPT_PARAMS.p,
      maxmem: SCRYPT_PARAMS.MAXMEM,
    });
    await expect(verifyPassword('another-pass-42', salt.toString('base64'), derived.toString('base64'))).resolves.toBe(true);
  });

  it('từ chối hash bị sửa 1 ký tự (giữa nguyên độ dài)', async () => {
    const flipped = 'A' + HASH_B64.slice(1);
    await expect(verifyPassword(PASSWORD, SALT_B64, flipped)).resolves.toBe(false);
  });

  it('từ chối hash sinh với THAM SỐ TRỘI (N=4096 thay vì 16384) — chặn param drift', async () => {
    const salt = Buffer.from('0123456789abcdef');
    const drifted = scryptSync(PASSWORD, Buffer.concat([salt, Buffer.from('Bw==', 'base64')]), 32, {
      N: 4096,
      r: 8,
      p: 1,
      maxmem: SCRYPT_PARAMS.MAXMEM,
    });
    await expect(verifyPassword(PASSWORD, salt.toString('base64'), drifted.toString('base64'))).resolves.toBe(false);
  });

  it('verify được hash NGẮN HƠN 32 bytes (keylen theo expected.length — đúng brief)', async () => {
    const salt = Buffer.from('0123456789abcdef');
    const derived16 = scryptSync(PASSWORD, Buffer.concat([salt, Buffer.from('Bw==', 'base64')]), 16, {
      N: SCRYPT_PARAMS.N,
      r: SCRYPT_PARAMS.r,
      p: SCRYPT_PARAMS.p,
      maxmem: SCRYPT_PARAMS.MAXMEM,
    });
    await expect(verifyPassword(PASSWORD, salt.toString('base64'), derived16.toString('base64'))).resolves.toBe(true);
  });
});

describe('hashPasswordScrypt + parseScryptHash — composite "saltB64:hashB64" (DDL comment §15 T1)', () => {
  it('round-trip: hash → parse → verify true; đúng format composite', async () => {
    const stored = await hashPasswordScrypt(PASSWORD);
    expect(stored).toMatch(/^[A-Za-z0-9+/=]+:[A-Za-z0-9+/=]+$/);
    const parsed = parseScryptHash(stored);
    expect(parsed).not.toBeNull();
    await expect(verifyPassword(PASSWORD, parsed!.saltB64, parsed!.hashB64)).resolves.toBe(true);
  });

  it('salt truyền vào được giữ nguyên (import cần salt từ Firebase export)', async () => {
    const stored = await hashPasswordScrypt(PASSWORD, SALT_B64);
    const parsed = parseScryptHash(stored);
    expect(parsed!.saltB64).toBe(SALT_B64);
    await expect(verifyPassword(PASSWORD, parsed!.saltB64, parsed!.hashB64)).resolves.toBe(true);
  });

  it('parseScryptHash từ chối: null, rỗng, argon2, thiếu ":", base64 hỏng', () => {
    expect(parseScryptHash(null)).toBeNull();
    expect(parseScryptHash('')).toBeNull();
    expect(parseScryptHash('$argon2id$v=19$m=19456,t=2,p=1$c2FsdA$aGFzaA')).toBeNull();
    expect(parseScryptHash('khong-co-dau-hai-cham')).toBeNull();
    expect(parseScryptHash('!!!khong-phai-base64:YWJjZA==')).toBeNull();
    expect(parseScryptHash('YWJjZA==:!!!hash-hong')).toBeNull();
  });

  it('known-vector dạng composite cũng parse + verify được (chuẩn lưu auth.users.password_hash)', async () => {
    const parsed = parseScryptHash(`${SALT_B64}:${HASH_B64}`);
    expect(parsed).not.toBeNull();
    await expect(verifyPassword(PASSWORD, parsed!.saltB64, parsed!.hashB64)).resolves.toBe(true);
  });
});
