// app.test.ts — convention smoke tests: health shape (conventions/02), error envelope
// (conventions/04), JWT guard (conventions/08 rule 4), full CRUD on the default
// resource with an in-memory repo fake (no real database needed).
import jwt from 'jsonwebtoken';
import { describe, expect, it } from 'vitest';
import { buildApp } from './app.js';
import { loadEnv } from './env.js';
import { MemoryItemsRepo } from './repo.memory.js';

const PORT = 3002;
const SECRET = 'test-secret-not-real-32chars-xxxxxxx';
const env = loadEnv({ PORT: String(PORT), JWT_SECRET: SECRET, DATABASE_URL: 'postgres://test:test@127.0.0.1:5432/test', LOG_LEVEL: 'warn' });

function token(overrides: Record<string, unknown> = {}): string {
  // iss mặc định 'auth-mock' (v2 pin §1) — token thật từ auth-svc luôn mang iss.
  return jwt.sign(
    { sub: '11111111-1111-4111-8111-111111111111', email: 'alice@demo.local', roles: ['admin'], iss: 'auth-mock', ...overrides },
    SECRET,
    { expiresIn: '5m' },
  );
}

const BASE = '/api/ai-grading-svc';

function app() {
  return buildApp({ env, repo: new MemoryItemsRepo() });
}

describe('health (conventions/02)', () => {
  it('healthz returns {"status":"ok"} — fixed shape (boot-smoke greps it)', async () => {
    const a = app();
    const res = await a.inject({ method: 'GET', url: '/healthz' });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ status: 'ok' });
    // mirror under the prefix — rule 6
    const mirror = await a.inject({ method: 'GET', url: BASE + '/healthz' });
    expect(mirror.statusCode).toBe(200);
    await a.close();
  });

  it('readyz ready → 200; dependency down → 503 DEPENDENCY_DOWN envelope', async () => {
    const okRepo = {
      list: async () => ({ items: [], total: 0 }),
      get: async () => null,
      create: async (name: string) => ({ id: 'x', name, createdAt: '', updatedAt: '' }),
      update: async () => null,
      remove: async () => false,
      ping: async () => {},
    };
    const ok = buildApp({ env, repo: okRepo });
    expect((await ok.inject({ method: 'GET', url: '/readyz' })).statusCode).toBe(200);
    await ok.close();

    const downRepo = { ...okRepo, ping: async () => { throw new Error('db gone'); } };
    const down = buildApp({ env, repo: downRepo });
    const res = await down.inject({ method: 'GET', url: '/readyz' });
    expect(res.statusCode).toBe(503);
    expect(res.json().error.code).toBe('DEPENDENCY_DOWN');
    await down.close();
  });
});

describe('auth dual-issuer (token-contract §6 T3b — transition S2–S6)', () => {
  it('iss=wakii-auth (S2 /api/auth/v1/*) → guard pass (200)', async () => {
    const a = app();
    const res = await a.inject({ method: 'GET', url: BASE + '/items', headers: { authorization: 'Bearer ' + token({ iss: 'wakii-auth' }) } });
    expect(res.statusCode).toBe(200);
    await a.close();
  });

  it('iss lạ → 401 UNAUTHORIZED', async () => {
    const a = app();
    const res = await a.inject({ method: 'GET', url: BASE + '/items', headers: { authorization: 'Bearer ' + token({ iss: 'not-a-known-issuer' }) } });
    expect(res.statusCode).toBe(401);
    expect(res.json().error.code).toBe('UNAUTHORIZED');
    await a.close();
  });
});

describe('items CRUD (conventions/04 + 08)', () => {
  it('no token → 401 UNAUTHORIZED envelope (the service blocks, not the gateway)', async () => {
    const a = app();
    const res = await a.inject({ method: 'GET', url: BASE + '/items' });
    expect(res.statusCode).toBe(401);
    const body = res.json();
    expect(body.error.code).toBe('UNAUTHORIZED');
    expect(body.error).toHaveProperty('requestId');
    await a.close();
  });

  it('create → 201, list → paginated {items,total}, get → item', async () => {
    const a = app();
    const auth = { authorization: 'Bearer ' + token() };
    const created = await a.inject({ method: 'POST', url: BASE + '/items', headers: auth, payload: { name: 'first task' } });
    expect(created.statusCode).toBe(201);
    const item = created.json();
    expect(item.name).toBe('first task');

    const list = await a.inject({ method: 'GET', url: BASE + '/items?limit=1&offset=0', headers: auth });
    expect(list.statusCode).toBe(200);
    expect(list.json()).toMatchObject({ total: 1 });
    expect(list.json().items).toHaveLength(1);

    const got = await a.inject({ method: 'GET', url: BASE + '/items/' + item.id, headers: auth });
    expect(got.statusCode).toBe(200);
    expect(got.json().id).toBe(item.id);
    await a.close();
  });

  it('patch → 200 with updated name; patch unknown id → 404 envelope', async () => {
    const a = app();
    const auth = { authorization: 'Bearer ' + token() };
    const created = await a.inject({ method: 'POST', url: BASE + '/items', headers: auth, payload: { name: 'before' } });
    const id = created.json().id;

    // TIMESTAMP MS-PRECISION — create/patch cùng 1ms → updatedAt === createdAt
    // (flake thật: loop-run 6/10/2026). Đảm bảo đồng hồ trôi qua ranh giới ms.
    await new Promise((r) => setTimeout(r, 5));

    const patched = await a.inject({ method: 'PATCH', url: BASE + '/items/' + id, headers: auth, payload: { name: 'after' } });
    expect(patched.statusCode).toBe(200);
    expect(patched.json().name).toBe('after');
    expect(patched.json().updatedAt).not.toBe(patched.json().createdAt);

    const missing = await a.inject({
      method: 'PATCH',
      url: BASE + '/items/00000000-0000-4000-8000-000000000000',
      headers: auth,
      payload: { name: 'ghost' },
    });
    expect(missing.statusCode).toBe(404);
    expect(missing.json().error.code).toBe('NOT_FOUND');
    await a.close();
  });

  it('delete → 204, then get → 404; delete unknown id → 404', async () => {
    const a = app();
    const auth = { authorization: 'Bearer ' + token() };
    const created = await a.inject({ method: 'POST', url: BASE + '/items', headers: auth, payload: { name: 'to delete' } });
    const id = created.json().id;

    const del = await a.inject({ method: 'DELETE', url: BASE + '/items/' + id, headers: auth });
    expect(del.statusCode).toBe(204);
    expect(await a.inject({ method: 'GET', url: BASE + '/items/' + id, headers: auth }).then((r) => r.statusCode)).toBe(404);

    const delAgain = await a.inject({ method: 'DELETE', url: BASE + '/items/' + id, headers: auth });
    expect(delAgain.statusCode).toBe(404);
    await a.close();
  });

  it('invalid body → 400 VALIDATION_ERROR; invalid uuid param → 400', async () => {
    const a = app();
    const auth = { authorization: 'Bearer ' + token() };
    const badName = await a.inject({ method: 'POST', url: BASE + '/items', headers: auth, payload: { name: '' } });
    expect(badName.statusCode).toBe(400);
    expect(badName.json().error.code).toBe('VALIDATION_ERROR');

    const badId = await a.inject({ method: 'GET', url: BASE + '/items/not-a-uuid', headers: auth });
    expect(badId.statusCode).toBe(400);
    expect(badId.json().error.code).toBe('VALIDATION_ERROR');
    await a.close();
  });

  it('unknown route → 404 NOT_FOUND envelope', async () => {
    const a = app();
    const res = await a.inject({ method: 'GET', url: BASE + '/does-not-exist' });
    expect(res.statusCode).toBe(404);
    expect(res.json().error.code).toBe('NOT_FOUND');
    await a.close();
  });
});

// ─── S1: grading domain (§3.3 ai-grading-svc, §3.5 async contract) ───
describe('grading routes', () => {
  it('speech-token: fake mode khi chưa có AZURE key — không bao giờ trả long-lived key', async () => {
    delete process.env.AZURE_SPEECH_KEY;
    const res = await app().inject({ method: 'POST', url: `${BASE}/ai/v1/speech-token` });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.mode).toBe('fake');
    expect(body.expiresIn).toBeLessThanOrEqual(600); // short-lived, luôn
  });

  it('grading job: 202 + handle; kết quả deterministic qua fake provider', async () => {
    // CÙNG app instance: store per-app — poll handle trên service đã enqueue.
    const a = app();
    const res = await a.inject({
      method: 'POST',
      url: `${BASE}/ai/v1/grading/jobs`,
      payload: { attemptId: 'a-1', kind: 'speaking', prompt: 'Describe your city', audioRef: 'media/x.webm' },
    });
    expect(res.statusCode).toBe(202);
    const { jobId, provider } = res.json();
    expect(provider).toBe('fake');
    expect(jobId).toBeDefined();
    // async settle — poll một lúc
    for (let i = 0; i < 20; i++) {
      const got = await a.inject({ method: 'GET', url: `${BASE}/ai/v1/grading/jobs/${jobId}` });
      const j = got.json();
      if (j.status === 'done') {
        expect(j.result.score).toBeGreaterThanOrEqual(0);
        expect(j.result.score).toBeLessThanOrEqual(100);
        await a.close();
        return;
      }
      await new Promise((r) => setTimeout(r, 25));
    }
    await a.close();
    throw new Error('job không done sau 500ms — fake provider phải gần-tức-thời');
  });

  it('grading job: thiếu field → 400 envelope', async () => {
    const res = await app().inject({ method: 'POST', url: `${BASE}/ai/v1/grading/jobs`, payload: { kind: 'speaking' } });
    expect(res.statusCode).toBe(400);
    expect(res.json().error.code).toBe('BAD_REQUEST');
  });
});
