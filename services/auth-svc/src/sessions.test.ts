// sessions.test.ts — S2 session surface v1 (master plan §15 Slice 2 Task 1,
// Step 3): POST /api/auth/v1/{login,refresh,logout} — JWT access 15m
// iss=wakii-auth + refresh 30d (sha256 at rest, rotation revoke-old, reuse →
// revoke-all) + audit_events row trên MỌI login/refresh/fail.
// Không postgres: InMemorySessionStore (sessions.test-support.ts) mirror đúng
// CAS semantics; postgres thật chứng minh ở sessions.drizzle.integration.test.ts.
import { describe, expect, it } from 'vitest';
import jwt from 'jsonwebtoken';
import { hashPassword } from './auth-crypto.js';
import { buildApp } from './app.js';
import type { Env } from './env.js';
import { hashPasswordScrypt } from './scrypt.js';
import { InMemoryAuthRepo, aliceRow } from './repo.test-support.js';
import { InMemorySessionStore, type SessionUserRow } from './sessions.test-support.js';

const SECRET = 'test-secret-at-least-32-characters!!';
const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

function makeEnv(): Env {
  return {
    port: 8090,
    databaseUrl: 'postgres://unused',
    jwtSecret: SECRET,
    accessTokenTtl: '30m', // của surface v2 — v1 pin 15m riêng (§15 T1 Step 3)
    authDevPassword: 'demo-password',
    usersFixturePath: null,
    corsDevOrigin: '',
    logLevel: 'error',
  };
}

async function buildTestApp(seed: SessionUserRow[] = []) {
  const store = new InMemorySessionStore(seed);
  const app = buildApp({ env: makeEnv(), repo: new InMemoryAuthRepo([aliceRow()]), sessions: store });
  return { app, store };
}

async function migratedUser(overrides: Partial<SessionUserRow> = {}): Promise<SessionUserRow> {
  return {
    id: '33333333-3333-4333-8333-333333333333',
    firebaseUid: 'fixtureUid001',
    email: 'migrated.user@rehearsal.invalid',
    displayName: 'Migrated User',
    roles: ['user'],
    passwordHash: await hashPasswordScrypt('fixture-pass-1'),
    ...overrides,
  };
}

async function legacyUser(): Promise<SessionUserRow> {
  return {
    id: '44444444-4444-4444-8444-444444444444',
    firebaseUid: null,
    email: 'legacy.user@demo.local',
    displayName: 'Legacy User',
    roles: ['admin'], // mảng legacy users.roles (epic auth-real)
    passwordHash: await hashPassword('demo-password'), // argon2id
  };
}

const login = (app: { inject: (opts: unknown) => Promise<{ statusCode: number; json: () => unknown }> }, email: string, password: string) =>
  app.inject({ method: 'POST', url: '/api/auth/v1/login', payload: { email, password } }) as unknown as Promise<{
    statusCode: number;
    json: () => {
      user?: { id: string; email: string; displayName: string; roles: string[] };
      accessToken?: string;
      refreshToken?: string;
      error?: { code: string; message: string };
    };
  }>;

// ------------------------------------------------------------------ login ----

describe('POST /api/auth/v1/login — JWT 15m iss=wakii-auth + session 30d + audit', () => {
  it('200 → {user, accessToken, refreshToken}; claims sub/roles/iss đúng; TTL = 900s', async () => {
    const user = await migratedUser();
    const { app, store } = await buildTestApp([user]);
    store.seedUser(user, ['teacher']); // auth.roles table wins

    const res = await login(app, 'Migrated.User@Rehearsal.invalid', 'fixture-pass-1');
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.user).toEqual({
      id: user.id,
      email: 'migrated.user@rehearsal.invalid',
      displayName: 'Migrated User',
      roles: ['teacher'], // auth.roles là nguồn sự thật S2
    });

    // JWT round-trip: HS256 + iss=wakii-auth + sub + roles + TTL 15m (900s)
    const claims = jwt.verify(body.accessToken!, SECRET, { algorithms: ['HS256'], issuer: 'wakii-auth' }) as jwt.JwtPayload;
    expect(claims.sub).toBe(user.id);
    expect(claims.roles).toEqual(['teacher']);
    expect(claims.exp! - claims.iat!).toBe(900);
    expect(claims.iss).toBe('wakii-auth');

    // refresh 30d — hashed at rest (DB không chứa raw)
    expect(body.refreshToken).not.toContain('.');
    expect(body.refreshToken!.length).toBeGreaterThanOrEqual(40);
    const row = store.rowByToken(body.refreshToken!);
    expect(row).toBeDefined();
    expect(row!.tokenHash).not.toBe(body.refreshToken);
    const age = row!.expiresAt.getTime() - Date.now();
    expect(age).toBeGreaterThan(THIRTY_DAYS_MS - 5 * 60 * 1000);
    expect(age).toBeLessThanOrEqual(THIRTY_DAYS_MS);

    // audit_events: login thành công phải có row
    expect(store.auditLog).toContainEqual(expect.objectContaining({ action: 'login', actor: 'migrated.user@rehearsal.invalid', target: user.id }));
  });

  it('user legacy argon2 (auth-real) login được — dispatch theo định dạng hash', async () => {
    const user = await legacyUser();
    const { app } = await buildTestApp([user]);
    const res = await login(app, user.email, 'demo-password');
    expect(res.statusCode).toBe(200);
    const claims = jwt.verify(res.json().accessToken!, SECRET, { issuer: 'wakii-auth' }) as jwt.JwtPayload;
    expect(claims.roles).toEqual(['admin']); // fallback users.roles khi auth.roles rỗng
  });

  it('401 password sai + audit login_fail (actor = email thử)', async () => {
    const user = await migratedUser();
    const { app, store } = await buildTestApp([user]);
    const res = await login(app, user.email, 'totally-wrong');
    expect(res.statusCode).toBe(401);
    expect(res.json().error?.code).toBe('UNAUTHORIZED');
    expect(store.auditLog).toContainEqual(expect.objectContaining({ action: 'login_fail', actor: user.email }));
  });

  it('401 email lạ (không leak tồn tại — message chung) + audit login_fail', async () => {
    const { app, store } = await buildTestApp([]);
    const res = await login(app, 'nobody@nowhere.invalid', 'whatever-1');
    expect(res.statusCode).toBe(401);
    expect(res.json().error?.code).toBe('UNAUTHORIZED');
    expect(store.auditLog).toContainEqual(expect.objectContaining({ action: 'login_fail', actor: 'nobody@nowhere.invalid' }));
  });

  it('401 user không có hash (SSO-only — passwordHash null)', async () => {
    const user = await migratedUser({ passwordHash: null });
    const { app } = await buildTestApp([user]);
    const res = await login(app, user.email, 'fixture-pass-1');
    expect(res.statusCode).toBe(401);
  });
});

// ---------------------------------------------------------------- refresh ----

describe('POST /api/auth/v1/refresh — rotation revoke-old + reuse-detect + audit', () => {
  it('200 → cặp MỚI; session cũ revoked; access mới đúng claims; audit refresh', async () => {
    const user = await migratedUser();
    const { app, store } = await buildTestApp([user]);
    store.seedUser(user, ['teacher']); // auth.roles table wins (mirror login test)
    const first = await login(app, user.email, 'fixture-pass-1');
    const oldRefresh = first.json().refreshToken!;

    const res = await app.inject({ method: 'POST', url: '/api/auth/v1/refresh', payload: { refreshToken: oldRefresh } });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(Object.keys(body).sort()).toEqual(['accessToken', 'refreshToken'].sort());
    expect(body.refreshToken).not.toBe(oldRefresh); // rotation — luôn token mới

    const oldRow = store.rowByToken(oldRefresh)!;
    expect(oldRow.revokedAt).not.toBeNull(); // revoke-old
    const newRow = store.rowByToken(body.refreshToken!)!;
    expect(newRow.revokedAt).toBeNull();
    expect(newRow.userId).toBe(user.id);

    // claims của access mới vẫn đúng issuer/roles
    const claims = jwt.verify(body.accessToken!, SECRET, { issuer: 'wakii-auth' }) as jwt.JwtPayload;
    expect(claims.sub).toBe(user.id);
    expect(claims.roles).toEqual(['teacher']);

    expect(store.auditLog).toContainEqual(expect.objectContaining({ action: 'refresh', actor: user.id }));
  });

  it('REUSE token đã rotate → 401 + revoke TẤT CẢ session của user + audit refresh_fail', async () => {
    const user = await migratedUser();
    const { app, store } = await buildTestApp([user]);
    store.seedUser(user, ['teacher']);
    const r1 = await login(app, user.email, 'fixture-pass-1');
    const r2 = await login(app, user.email, 'fixture-pass-1'); // session thứ 2
    const rotated = r1.json().refreshToken!;
    await app.inject({ method: 'POST', url: '/api/auth/v1/refresh', payload: { refreshToken: rotated } });

    const res = await app.inject({ method: 'POST', url: '/api/auth/v1/refresh', payload: { refreshToken: rotated } });
    expect(res.statusCode).toBe(401);

    // strict — cả session CÒN LIVE của user cũng bị revoke (token-contract §3)
    const live = store.sessionRows.filter((r) => r.userId === user.id && r.revokedAt === null);
    expect(live).toHaveLength(0);
    const second = r2.json().refreshToken!;
    const after = await app.inject({ method: 'POST', url: '/api/auth/v1/refresh', payload: { refreshToken: second } });
    expect(after.statusCode).toBe(401);

    expect(store.auditLog).toContainEqual(expect.objectContaining({ action: 'refresh_fail', actor: user.id }));
  });

  it('401 token lạ → KHÔNG revoke gì, audit refresh_fail (actor null — không biết user)', async () => {
    const user = await migratedUser();
    const { app, store } = await buildTestApp([user]);
    const ok = await login(app, user.email, 'fixture-pass-1');
    const liveBefore = store.sessionRows.filter((r) => r.revokedAt === null).length;
    expect(liveBefore).toBeGreaterThan(0);

    const res = await app.inject({ method: 'POST', url: '/api/auth/v1/refresh', payload: { refreshToken: 'not-a-known-token' } });
    expect(res.statusCode).toBe(401);
    expect(store.sessionRows.filter((r) => r.revokedAt === null).length).toBe(liveBefore);
    expect(store.auditLog).toContainEqual(expect.objectContaining({ action: 'refresh_fail', actor: null }));

    // session thật vẫn hoạt động
    const good = await app.inject({ method: 'POST', url: '/api/auth/v1/refresh', payload: { refreshToken: ok.json().refreshToken } });
    expect(good.statusCode).toBe(200);
  });
});

// ----------------------------------------------------------------- logout ----

describe('POST /api/auth/v1/logout — 204 idempotent + revoke + audit', () => {
  it('204 → session revoked; refresh sau đó 401; logout LẠI vẫn 204; audit logout', async () => {
    const user = await migratedUser();
    const { app, store } = await buildTestApp([user]);
    const first = await login(app, user.email, 'fixture-pass-1');
    const refreshToken = first.json().refreshToken!;

    const res = await app.inject({ method: 'POST', url: '/api/auth/v1/logout', payload: { refreshToken } });
    expect(res.statusCode).toBe(204);
    expect(store.rowByToken(refreshToken)!.revokedAt).not.toBeNull();

    const afterLogout = await app.inject({ method: 'POST', url: '/api/auth/v1/refresh', payload: { refreshToken } });
    expect(afterLogout.statusCode).toBe(401);

    const again = await app.inject({ method: 'POST', url: '/api/auth/v1/logout', payload: { refreshToken } });
    expect(again.statusCode).toBe(204); // idempotent — không leak tồn tại

    expect(store.auditLog).toContainEqual(expect.objectContaining({ action: 'logout' }));
  });
});
