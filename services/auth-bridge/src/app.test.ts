// app.test.ts — envelope + health + 404 shape (conventions/02/04 — mirror auth-svc
// app.test.ts): service KHÔNG phụ thuộc postgres/network vẫn kiểm được assembly.
import { describe, expect, it } from 'vitest';
import { buildApp } from './app.js';
import { EXCHANGE_PATH } from './exchange.js';
import { fakeVerifier, InMemoryExchangeStore } from './exchange.test-support.js';
import type { Env } from './env.js';

function makeEnv(corsDevOrigin = ''): Env {
  return {
    port: 3005,
    databaseUrl: 'postgres://unused',
    jwtSecret: 'test-secret',
    firebaseProjectId: 'wakii-demo',
    firebaseJwksUrl: 'http://127.0.0.1:1/jwk',
    corsDevOrigin,
    logLevel: 'error',
  };
}

describe('buildApp assembly (không DB)', () => {
  it('GET /healthz → 200 {"status":"ok"} (naked — conventions/02 rule 1)', async () => {
    const app = buildApp({ env: makeEnv(), db: null, store: null, verifier: null, jwtSecret: 'x' });
    await app.ready();
    const res = await app.inject({ method: 'GET', url: '/healthz' });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ status: 'ok' });
  });

  it('exchange KHÔNG mount khi store/verifier thiếu (test build) → 404 envelope', async () => {
    const app = buildApp({ env: makeEnv(), db: null, store: null, verifier: null, jwtSecret: 'x' });
    await app.ready();
    const res = await app.inject({ method: 'POST', url: EXCHANGE_PATH, payload: { idToken: 'x' } });
    expect(res.statusCode).toBe(404);
    expect(res.json().error.code).toBe('NOT_FOUND');
  });

  it('404 ngoài route → envelope NOT_FOUND (conventions/04)', async () => {
    const app = buildApp({ env: makeEnv(), db: null, store: null, verifier: null, jwtSecret: 'x' });
    await app.ready();
    const res = await app.inject({ method: 'GET', url: '/api/auth/v1/khong-ton-tai' });
    expect(res.statusCode).toBe(404);
    expect(res.json().error).toMatchObject({ code: 'NOT_FOUND' });
    expect(res.json().error.requestId).toBeTruthy();
  });

  it('CORS dev: origin hợp lệ được echo, origin lạ không (conventions/07)', async () => {
    const app = buildApp({
      env: makeEnv('http://localhost:3000'),
      db: null,
      store: new InMemoryExchangeStore(),
      verifier: { verify: fakeVerifier({ uid: 'u1' }) },
      jwtSecret: 'x',
    });
    await app.ready();

    const ok = await app.inject({
      method: 'POST',
      url: EXCHANGE_PATH,
      headers: { origin: 'http://localhost:3000' },
      payload: { idToken: 'x' },
    });
    expect(ok.headers['access-control-allow-origin']).toBe('http://localhost:3000');

    const bad = await app.inject({
      method: 'POST',
      url: EXCHANGE_PATH,
      headers: { origin: 'http://evil.example' },
      payload: { idToken: 'x' },
    });
    expect(bad.headers['access-control-allow-origin']).toBeUndefined();
  });
});
