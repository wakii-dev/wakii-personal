// exchange.test.ts — POST /api/auth/v1/exchange (master plan §15 T3 Step 2):
// find-or-create theo firebase_uid + wakii JWT + session 30d + audit MỌI nhánh.
// Verifier thay bằng fake (RS256 thật ở firebase-verify.test.ts); store in-memory.
import { describe, expect, it } from 'vitest';
import jwt from 'jsonwebtoken';
import { buildApp } from './app.js';
import { EXCHANGE_PATH as exchangeRouteMounted } from './exchange.js';
import { fakeVerifier, InMemoryExchangeStore } from './exchange.test-support.js';
import type { Env } from './env.js';
import { S2_REFRESH_TTL_MS, WAKII_ISSUER } from './wakii-token.js';

const SECRET = 'test-secret-exchange';

function makeEnv(): Env {
  return {
    port: 3005,
    databaseUrl: 'postgres://unused',
    jwtSecret: SECRET,
    firebaseProjectId: 'wakii-demo',
    firebaseJwksUrl: 'http://127.0.0.1:1/jwk', // fake verifier không đụng
    corsDevOrigin: '',
    logLevel: 'error',
  };
}

const FB_PRINCIPAL = { uid: 'fb-uid-1', email: 'legacy@dol.vn', name: 'Legacy User', email_verified: true };

async function build(store: InMemoryExchangeStore) {
  const app = buildApp({
    env: makeEnv(),
    db: null,
    store,
    verifier: { verify: fakeVerifier(FB_PRINCIPAL) },
    jwtSecret: SECRET,
  });
  await app.ready();
  return app;
}

function seedMigratedUser(store: InMemoryExchangeStore) {
  store.users.set('11111111-1111-4111-8111-111111111111', {
    id: '11111111-1111-4111-8111-111111111111',
    email: 'legacy@dol.vn',
    displayName: 'Migrated User',
    firebaseUid: 'fb-uid-1',
    deleted: false,
    roles: ['student'], // auth.roles là nguồn sự thật — không fallback
  });
}

describe('POST /api/auth/v1/exchange', () => {
  it('user đã migrate (firebase_uid khớp) → 200 wakii JWT + session 30d, không tạo user mới', async () => {
    const store = new InMemoryExchangeStore();
    seedMigratedUser(store);
    const app = await build(store);

    const res = await app.inject({ method: 'POST', url: exchangeRouteMounted, payload: { idToken: 'x' } });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.user).toEqual({
      id: '11111111-1111-4111-8111-111111111111',
      email: 'legacy@dol.vn',
      displayName: 'Migrated User',
      roles: ['student'],
    });

    // wakii JWT: HS256, iss=wakii-auth, sub=UUID, TTL 15m (token-contract §9)
    const claims = jwt.verify(body.accessToken, SECRET) as jwt.JwtPayload;
    expect(claims.iss).toBe(WAKII_ISSUER);
    expect(claims.sub).toBe('11111111-1111-4111-8111-111111111111');
    expect(claims.roles).toEqual(['student']);
    expect(claims.exp! - claims.iat!).toBe(900);

    // session 30d, raw refresh không bao giờ lưu — chỉ sha256
    expect(store.sessions).toHaveLength(1);
    expect(store.sessions[0].userId).toBe('11111111-1111-4111-8111-111111111111');
    expect(store.sessions[0].tokenHash).toMatch(/^[0-9a-f]{64}$/);
    expect(body.refreshToken).not.toBe(store.sessions[0].tokenHash);
    expect(store.sessions[0].expiresAt.getTime() - Date.now())
      .toBeGreaterThan(S2_REFRESH_TTL_MS - 60_000);

    // audit đúng 1 row exchange
    expect(store.audit).toEqual([
      { actor: 'fb-uid-1', action: 'exchange', target: '11111111-1111-4111-8111-111111111111', after: { roles: ['student'] } },
    ]);
  });

  it('user chưa migrate nhưng email khớp → ADOPT (backfill firebase_uid), không tạo trùng', async () => {
    const store = new InMemoryExchangeStore();
    store.users.set('22222222-2222-4222-8222-222222222222', {
      id: '22222222-2222-4222-8222-222222222222',
      email: 'legacy@dol.vn',
      displayName: 'Auth-real User',
      firebaseUid: null, // chưa có firebase_uid
      deleted: false,
      roles: ['user'],
    });
    const app = await build(store);

    const res = await app.inject({ method: 'POST', url: exchangeRouteMounted, payload: { idToken: 'x' } });
    expect(res.statusCode).toBe(200);
    expect(res.json().user.id).toBe('22222222-2222-4222-8222-222222222222');
    expect(store.users.get('22222222-2222-4222-8222-222222222222')!.firebaseUid).toBe('fb-uid-1');
    expect(store.users.size).toBe(1);
  });

  it('user lạ hoàn toàn → CREATE SSO-only (password_hash null concept — role user, audit exchange)', async () => {
    const store = new InMemoryExchangeStore();
    const app = await build(store);

    const res = await app.inject({ method: 'POST', url: exchangeRouteMounted, payload: { idToken: 'x' } });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.user.email).toBe('legacy@dol.vn');
    expect(body.user.roles).toEqual(['user']);
    expect(store.users.size).toBe(1);
    const created = [...store.users.values()][0];
    expect(created.firebaseUid).toBe('fb-uid-1');
    // 2 audit rows: exchange + không có fail
    expect(store.audit.map((a) => a.action)).toEqual(['exchange']);
  });

  it('token không có email → CREATE với placeholder email theo uid (user anonymous Firebase)', async () => {
    const store = new InMemoryExchangeStore();
    const app = buildApp({
      env: makeEnv(),
      db: null,
      store,
      verifier: { verify: fakeVerifier({ uid: 'fb-anon-9' }) },
      jwtSecret: SECRET,
    });
    await app.ready();

    const res = await app.inject({ method: 'POST', url: exchangeRouteMounted, payload: { idToken: 'x' } });
    expect(res.statusCode).toBe(200);
    expect(res.json().user.email).toBe('firebase-fb-anon-9@sso.wakii.local');
  });

  it('invalid token (verifier reject) → 401 UNAUTHORIZED + audit exchange_fail', async () => {
    const store = new InMemoryExchangeStore();
    const app = buildApp({
      env: makeEnv(),
      db: null,
      store,
      verifier: { verify: fakeVerifier(new Error('FirebaseTokenError')) },
      jwtSecret: SECRET,
    });
    await app.ready();

    const res = await app.inject({ method: 'POST', url: exchangeRouteMounted, payload: { idToken: 'garbage' } });
    expect(res.statusCode).toBe(401);
    expect(res.json().error).toMatchObject({ code: 'UNAUTHORIZED', message: 'Invalid Firebase token' });
    expect(store.audit).toEqual([
      { actor: null, action: 'exchange_fail', target: null, after: { reason: 'invalid_token' } },
    ]);
    expect(store.sessions).toHaveLength(0);
  });

  it('user soft-deleted (cả theo uid lẫn email) → 401 disabled, KHÔNG tạo lại', async () => {
    const store = new InMemoryExchangeStore();
    store.users.set('33333333-3333-4333-8333-333333333333', {
      id: '33333333-3333-4333-8333-333333333333',
      email: 'legacy@dol.vn',
      displayName: 'Deleted User',
      firebaseUid: 'fb-uid-1',
      deleted: true,
      roles: ['user'],
    });
    const app = await build(store);

    const res = await app.inject({ method: 'POST', url: exchangeRouteMounted, payload: { idToken: 'x' } });
    expect(res.statusCode).toBe(401);
    expect(res.json().error.code).toBe('UNAUTHORIZED');
    expect(store.audit).toEqual([
      { actor: 'fb-uid-1', action: 'exchange_fail', target: null, after: { reason: 'disabled' } },
    ]);
    expect(store.users.size).toBe(1); // không tạo user mới
    expect(store.sessions).toHaveLength(0);
  });

  it('payload thiếu idToken → 400 VALIDATION_ERROR (schema)', async () => {
    const store = new InMemoryExchangeStore();
    const app = await build(store);
    const res = await app.inject({ method: 'POST', url: exchangeRouteMounted, payload: {} });
    expect(res.statusCode).toBe(400);
    expect(res.json().error.code).toBe('VALIDATION_ERROR');
  });

  it('token bucket in-memory (lớp 2 — ENRICH): 11 request nhanh liên tiếp → #11+ 429 RATE_LIMITED', async () => {
    const store = new InMemoryExchangeStore();
    const app = await build(store);
    const statuses: number[] = [];
    for (let i = 0; i < 12; i++) {
      const res = await app.inject({ method: 'POST', url: exchangeRouteMounted, payload: { idToken: 'x' } });
      statuses.push(res.statusCode);
    }
    // burst 10 + 1 đang rơi ngay lúc bucket sinh (10 - 1 còn lại + refill ≈ 0) —
    // chốt: KHÔNG vượt quá burst và có 429; số 200 chính xác phụ thuộc refill ms
    expect(statuses.filter((s) => s === 200).length).toBeLessThanOrEqual(10);
    expect(statuses).toContain(429);
    const last = await app.inject({ method: 'POST', url: exchangeRouteMounted, payload: { idToken: 'x' } });
    expect(last.statusCode).toBe(429);
    expect(last.json().error.code).toBe('RATE_LIMITED');
  });

  it('race adopt: uid bị gắn giữa chừng bởi request khác → re-resolve theo uid vẫn 200', async () => {
    const store = new InMemoryExchangeStore();
    // user theo email tồn tại NHƯNG firebase_uid đã bị request song song gắn trước
    store.users.set('44444444-4444-4444-8444-444444444444', {
      id: '44444444-4444-4444-8444-444444444444',
      email: 'other@dol.vn', // email KHÁC — findUserByEmail trượt
      displayName: 'Race Winner',
      firebaseUid: 'fb-uid-1',
      deleted: false,
      roles: ['user'],
    });
    const app = await build(store);
    const res = await app.inject({ method: 'POST', url: exchangeRouteMounted, payload: { idToken: 'x' } });
    expect(res.statusCode).toBe(200);
    expect(res.json().user.id).toBe('44444444-4444-4444-8444-444444444444');
  });
});
