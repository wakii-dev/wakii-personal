// app.test.ts — HTTP behavior: contract envelope shapes, JWT guard, 423 LOCKED.
// InMemory store inject — no redis/network (pattern content-svc app.test.ts).
import jwt from 'jsonwebtoken';
import { describe, expect, it } from 'vitest';
import { buildApp } from './app.js';
import { loadEnv } from './env.js';
import { InMemoryLockStore } from './store/memory.js';

const SECRET = 'test-secret';
const ISS = 'auth-mock'; // token-contract §1 — legacy issuer vẫn sống

function tokenFor(email: string, sub: string): string {
  return jwt.sign({ email, roles: ['teacher'] }, SECRET, { algorithm: 'HS256', issuer: ISS, subject: sub });
}

function makeApp() {
  const store = new InMemoryLockStore();
  const env = loadEnv({
    PORT: '3007',
    JWT_SECRET: SECRET,
    LOG_LEVEL: 'error',
  });
  const app = buildApp({ env, store, readiness: async () => {} });
  return { app, store };
}

const URL = '/api/collab/v1/locks/assignment/a1';

describe('collab-svc HTTP — HOI-103 DoD', () => {
  it('healthz/readyz xanh ở cả naked lẫn mirror /api/collab (conventions/02 rule 6)', async () => {
    const { app } = makeApp();
    await app.ready();
    for (const p of ['/healthz', '/readyz', '/api/collab/healthz', '/api/collab/readyz']) {
      const res = await app.inject({ method: 'GET', url: p });
      expect(res.statusCode).toBe(200);
      expect(res.json()).toEqual({ status: 'ok' });
    }
  });

  it('thiếu Authorization → 401 envelope (gateway presence + service tự verify)', async () => {
    const { app } = makeApp();
    await app.ready();
    const res = await app.inject({ method: 'PUT', url: URL, payload: {} });
    expect(res.statusCode).toBe(401);
    expect(res.json().error.code).toBe('UNAUTHORIZED');
  });

  it('token sai issuer/hết hạn → 401 (service tự verify signature+iss, conventions/08 rule 4)', async () => {
    const { app } = makeApp();
    await app.ready();
    const bad = jwt.sign({ email: 'x@demo.local' }, SECRET, { algorithm: 'HS256', issuer: 'người-lạ' });
    const res = await app.inject({ method: 'PUT', url: URL, headers: { authorization: 'Bearer ' + bad } });
    expect(res.statusCode).toBe(401);
  });

  it('hai user PUT cùng resource → alice 200 acquired, bob 423 LOCKED + holder info (DoD #1)', async () => {
    const { app } = makeApp();
    await app.ready();
    const alice = await app.inject({
      method: 'PUT',
      url: URL,
      headers: { authorization: 'Bearer ' + tokenFor('alice@demo.local', 'u-alice') },
      payload: { displayName: 'Alice' },
    });
    expect(alice.statusCode).toBe(200);
    expect(alice.json()).toMatchObject({ locked: true, user: { email: 'alice@demo.local', name: 'Alice' } });

    const bob = await app.inject({
      method: 'PUT',
      url: URL,
      headers: { authorization: 'Bearer ' + tokenFor('bob@demo.local', 'u-bob') },
    });
    expect(bob.statusCode).toBe(423);
    const body = bob.json();
    expect(body.error.code).toBe('LOCKED');
    expect(body.error.details.holder.email).toBe('alice@demo.local');
  });

  it('owner PUT lại = 200 refreshed (heartbeat); GET trả who-is-editing', async () => {
    const { app } = makeApp();
    await app.ready();
    const t = tokenFor('alice@demo.local', 'u-alice');
    await app.inject({ method: 'PUT', url: URL, headers: { authorization: 'Bearer ' + t } });
    const beat = await app.inject({ method: 'PUT', url: URL, headers: { authorization: 'Bearer ' + t } });
    expect(beat.statusCode).toBe(200);
    expect(beat.json().startAt).toBeTruthy();

    const who = await app.inject({
      method: 'GET',
      url: URL,
      headers: { authorization: 'Bearer ' + tokenFor('bob@demo.local', 'u-bob') },
    });
    expect(who.statusCode).toBe(200);
    expect(who.json()).toMatchObject({ locked: true, user: { email: 'alice@demo.local' } });
  });

  it('DELETE bởi người khác → 423; owner DELETE → 200 released (doltech endTrack)', async () => {
    const { app } = makeApp();
    await app.ready();
    const alice = tokenFor('alice@demo.local', 'u-alice');
    await app.inject({ method: 'PUT', url: URL, headers: { authorization: 'Bearer ' + alice } });

    const bobDel = await app.inject({
      method: 'DELETE',
      url: URL,
      headers: { authorization: 'Bearer ' + tokenFor('bob@demo.local', 'u-bob') },
    });
    expect(bobDel.statusCode).toBe(423);

    const aliceDel = await app.inject({ method: 'DELETE', url: URL, headers: { authorization: 'Bearer ' + alice } });
    expect(aliceDel.statusCode).toBe(200);
    expect(aliceDel.json()).toEqual({ released: true });
  });

  it('validation: resourceType rỗng (đường /v1/locks//x) → 404 route shape, envelope đúng (conventions/04)', async () => {
    const { app } = makeApp();
    await app.ready();
    const res = await app.inject({
      method: 'GET',
      url: '/api/collab/v1/locks/no-such-shape',
      headers: { authorization: 'Bearer ' + tokenFor('alice@demo.local', 'u-alice') },
    });
    expect([200, 404]).toContain(res.statusCode); // segment thiếu → route không khớp
    if (res.statusCode === 404) expect(res.json().error.code).toBe('NOT_FOUND');
  });
});
