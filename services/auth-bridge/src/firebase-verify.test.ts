// firebase-verify.test.ts — verify Firebase ID token THẬT (RS256): sinh keypair
// lúc test, JWKS serve qua http server cục bộ (inject FIREBASE_JWKS_URL) —
// đúng đường ống production (remote JWKS + kid rotation), không mock jose.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createServer, type Server } from 'node:http';
import { createHash, generateKeyPairSync, type KeyObject } from 'node:crypto';
import { SignJWT, exportJWK } from 'jose';
import { createFirebaseVerifier, firebaseIssuer, FirebaseTokenError } from './firebase-verify.js';

const PROJECT = 'wakii-demo';

const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
// keypair thứ 2 — mô phỏng Google ROTATE key (kid mới xuất hiện giữa chừng)
const { publicKey: publicKey2, privateKey: privateKey2 } = generateKeyPairSync('rsa', { modulusLength: 2048 });

const kid1 = createHash('sha1').update(publicKey.export({ type: 'spki', format: 'der' })).digest('hex');
const kid2 = createHash('sha1').update(publicKey2.export({ type: 'spki', format: 'der' })).digest('hex');

let jwksVersion: 'v1' | 'v2' = 'v1';
let jwksFetches = 0;
let server: Server;
let jwksUrl = '';

async function jwkSet(pairs: { key: KeyObject; kid: string }[]): Promise<string> {
  // Google JWKS thật gắn kid cho từng key — exportJWK KHÔNG sinh kid (match
  // theo kid của token header là cơ chế chuẩn, fixture phải làm đúng).
  const keys = await Promise.all(
    pairs.map(async ({ key, kid }) => ({ ...(await exportJWK(key)), kid, alg: 'RS256', use: 'sig' })),
  );
  return JSON.stringify({ keys });
}

beforeAll(async () => {
  server = createServer(async (_req, res) => {
    jwksFetches += 1;
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(await jwkSet(jwksVersion === 'v1' ? [{ key: publicKey, kid: kid1 }] : [{ key: publicKey2, kid: kid2 }]));
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = (server.address() as { port: number }).port;
  jwksUrl = `http://127.0.0.1:${port}/jwk`;
});

afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())));

async function signFbToken(overrides: {
  key?: 'k1' | 'k2';
  kid?: string;
  iss?: string;
  aud?: string;
  sub?: string;
  iatOffset?: number;
  expOffset?: number;
  extra?: Record<string, unknown>;
} = {}): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const key = overrides.key === 'k2' ? privateKey2 : privateKey;
  return new SignJWT({
    email: 'legacy@dol.vn',
    email_verified: true,
    name: 'Legacy User',
    user_id: overrides.sub ?? 'fb-uid-1',
    firebase: { sign_in_provider: 'password', identities: {} },
    ...overrides.extra,
  })
    .setProtectedHeader({ alg: 'RS256', kid: overrides.kid ?? (overrides.key === 'k2' ? kid2 : kid1) })
    .setIssuer(overrides.iss ?? firebaseIssuer(PROJECT))
    .setAudience(overrides.aud ?? PROJECT)
    .setSubject(overrides.sub ?? 'fb-uid-1')
    .setIssuedAt(now + (overrides.iatOffset ?? 0))
    .setExpirationTime(now + (overrides.expOffset ?? 3600))
    .sign(key);
}

describe('createFirebaseVerifier (remote JWKS thật — RS256)', () => {
  it('token hợp lệ → principal (uid/email/displayName/emailVerified)', async () => {
    const v = createFirebaseVerifier(PROJECT, jwksUrl, { cooldownDuration: 0 });
    const principal = await v.verify(await signFbToken());
    expect(principal).toEqual({
      uid: 'fb-uid-1',
      email: 'legacy@dol.vn',
      displayName: 'Legacy User',
      emailVerified: true,
    });
  });

  it('signature sai (thay payload sau khi ký, giữ header+sig) → FirebaseTokenError', async () => {
    const v = createFirebaseVerifier(PROJECT, jwksUrl, { cooldownDuration: 0 });
    const token = await signFbToken();
    const [header, , sig] = token.split('.');
    const tamperedPayload = Buffer.from(
      JSON.stringify({ iss: firebaseIssuer(PROJECT), aud: PROJECT, sub: 'attacker', exp: Math.floor(Date.now() / 1000) + 3600 }),
    ).toString('base64url');
    await expect(v.verify(`${header}.${tamperedPayload}.${sig}`)).rejects.toBeInstanceOf(FirebaseTokenError);
  });

  it('issuer khác project (project khác cùng Google) → reject', async () => {
    const v = createFirebaseVerifier(PROJECT, jwksUrl, { cooldownDuration: 0 });
    await expect(v.verify(await signFbToken({ iss: firebaseIssuer('other-project') }))).rejects.toBeInstanceOf(FirebaseTokenError);
  });

  it('DEV mode (projectId null): token issuer project BẤT KỲ signature đúng → chấp nhận (ENRICH: signature-only, iss/aud là việc cutover)', async () => {
    const v = createFirebaseVerifier(null, jwksUrl, { cooldownDuration: 0 });
    const principal = await v.verify(await signFbToken({ iss: firebaseIssuer('some-unknown-project') }));
    expect(principal.uid).toBe('fb-uid-1');
    // signature/exp vẫn là biên ở DEV mode
    await expect(v.verify(await signFbToken({ iatOffset: -7200, expOffset: -3600 }))).rejects.toBeInstanceOf(FirebaseTokenError);
    await expect(v.verify('garbage')).rejects.toBeInstanceOf(FirebaseTokenError);
  });

  it('audience khác project → reject', async () => {
    const v = createFirebaseVerifier(PROJECT, jwksUrl, { cooldownDuration: 0 });
    await expect(v.verify(await signFbToken({ aud: 'other-project' }))).rejects.toBeInstanceOf(FirebaseTokenError);
  });

  it('expired → reject', async () => {
    const v = createFirebaseVerifier(PROJECT, jwksUrl, { cooldownDuration: 0 });
    await expect(v.verify(await signFbToken({ iatOffset: -7200, expOffset: -3600 }))).rejects.toBeInstanceOf(FirebaseTokenError);
  });

  it('garbage (không phải JWT) → reject', async () => {
    const v = createFirebaseVerifier(PROJECT, jwksUrl, { cooldownDuration: 0 });
    await expect(v.verify('not-a-jwt')).rejects.toBeInstanceOf(FirebaseTokenError);
  });

  it('kid lạ (Google rotate key giữa chừng — §F4) → refetch JWKS tự hồi phục, token mới verify ok', async () => {
    const v = createFirebaseVerifier(PROJECT, jwksUrl, { cooldownDuration: 0 });
    const before = jwksFetches;
    jwksVersion = 'v2'; // server JWKS chỉ còn key MỚI
    const principal = await v.verify(await signFbToken({ key: 'k2' }));
    expect(principal.uid).toBe('fb-uid-1');
    expect(jwksFetches).toBeGreaterThan(before); // đã refetch vì kid lạ
  });
});
