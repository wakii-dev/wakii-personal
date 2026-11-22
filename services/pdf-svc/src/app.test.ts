// app.test.ts — convention smoke tests: health shape (conventions/02), error envelope
// (conventions/04), JWT guard (conventions/08 rule 4) with an in-memory repo fake
// (no real database needed) — pattern ai-grading-svc — plus the pdf render domain:
// enqueue 202 → poll status → download presigned-giả (MinIO wiring lands sau).
import jwt from 'jsonwebtoken';
import { describe, expect, it } from 'vitest';
import { buildApp } from './app.js';
import { loadEnv } from './env.js';
import { MemoryPdfJobsRepo } from './repo.memory.js';
import { fakePresignedUrl } from './routes/pdf.js';
import { objectKeyFor } from './render.js';

const PORT = 3003;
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

const BASE = '/api/pdf-svc';

function app(renderDelayMs?: number) {
  return buildApp({ env, repo: new MemoryPdfJobsRepo(), renderDelayMs });
}

function jobBody(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    kind: 'exam-report',
    payload: { attemptId: '41111111-1111-4111-8111-111111111111', locale: 'vi-VN' },
    ...overrides,
  };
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
      enqueue: async (kind: string, payload: Record<string, unknown>) => ({
        id: 'x', kind, payload, status: 'queued' as const, objectKey: null, renderMs: null, createdAt: '', finishedAt: null,
      }),
      get: async () => null,
      markDone: async () => null,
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

describe('auth + envelope (conventions/04 + 08)', () => {
  it('no token → 401 UNAUTHORIZED envelope trên cả 3 domain routes (service tự chặn, không phải gateway)', async () => {
    const a = app();
    // body hợp lệ — để body validation pass, chặn phải là JWT guard (401),
    // không phải 400 VALIDATION_ERROR chạy trước
    const noAuthPost = await a.inject({ method: 'POST', url: BASE + '/pdf/v1/jobs', payload: jobBody() });
    expect(noAuthPost.statusCode).toBe(401);
    expect(noAuthPost.json().error.code).toBe('UNAUTHORIZED');
    expect(noAuthPost.json().error).toHaveProperty('requestId');

    const noAuthGet = await a.inject({ method: 'GET', url: BASE + '/pdf/v1/jobs/00000000-0000-4000-8000-000000000000' });
    expect(noAuthGet.statusCode).toBe(401);
    expect(noAuthGet.json().error.code).toBe('UNAUTHORIZED');

    const noAuthDl = await a.inject({ method: 'GET', url: BASE + '/pdf/v1/jobs/00000000-0000-4000-8000-000000000000/download' });
    expect(noAuthDl.statusCode).toBe(401);
    expect(noAuthDl.json().error.code).toBe('UNAUTHORIZED');
    await a.close();
  });

  it('unknown route → 404 NOT_FOUND envelope', async () => {
    const a = app();
    const res = await a.inject({ method: 'GET', url: BASE + '/does-not-exist', headers: { authorization: 'Bearer ' + token() } });
    expect(res.statusCode).toBe(404);
    expect(res.json().error.code).toBe('NOT_FOUND');
    await a.close();
  });

  it('dual-issuer (token-contract §6 T3b): iss=wakii-auth (S2) → 202; iss lạ → 401', async () => {
    const a = app();
    const wakii = await a.inject({
      method: 'POST',
      url: BASE + '/pdf/v1/jobs',
      headers: { authorization: 'Bearer ' + token({ iss: 'wakii-auth' }) },
      payload: jobBody(),
    });
    expect(wakii.statusCode).toBe(202);

    const wrong = await a.inject({ method: 'GET', url: BASE + '/pdf/v1/jobs/00000000-0000-4000-8000-000000000000', headers: { authorization: 'Bearer ' + token({ iss: 'not-a-known-issuer' }) } });
    expect(wrong.statusCode).toBe(401);
    expect(wrong.json().error.code).toBe('UNAUTHORIZED');
    await a.close();
  });
});

// ─── Pdf render domain: POST /pdf/v1/jobs (enqueue → 202) ───
describe('enqueue jobs', () => {
  it('hợp lệ → 202 {id, status:"queued", createdAt} + payload echo nguyên vẹn', async () => {
    const a = app();
    const res = await a.inject({
      method: 'POST',
      url: BASE + '/pdf/v1/jobs',
      headers: { authorization: 'Bearer ' + token() },
      payload: jobBody(),
    });
    expect(res.statusCode).toBe(202);
    const job = res.json();
    expect(job.id).toMatch(/^[0-9a-f-]{36}$/); // uuid do DB/repo sinh
    expect(job.status).toBe('queued');
    expect(job.kind).toBe('exam-report');
    expect(job.payload).toEqual({ attemptId: '41111111-1111-4111-8111-111111111111', locale: 'vi-VN' });
    expect(job.createdAt).not.toBe('');
    expect(job.finishedAt).toBeNull();
    await a.close();
  });

  it('thiếu kind / thiếu payload / payload không phải object / kind quá dài → 400 VALIDATION_ERROR', async () => {
    const a = app();
    const auth = { authorization: 'Bearer ' + token() };
    const cases: Record<string, unknown>[] = [
      { payload: { x: 1 } }, // thiếu kind
      { kind: 'exam-report' }, // thiếu payload
      { kind: 'exam-report', payload: 'not-an-object' }, // payload không phải object
      { kind: 'x'.repeat(51), payload: {} }, // kind quá dài
    ];
    for (const payload of cases) {
      const res = await a.inject({ method: 'POST', url: BASE + '/pdf/v1/jobs', headers: auth, payload });
      expect(res.statusCode).toBe(400);
      expect(res.json().error.code).toBe('VALIDATION_ERROR');
    }
    await a.close();
  });
});

// ─── Pdf render domain: GET /pdf/v1/jobs/:id (status) + vòng đời ───
describe('job status lifecycle', () => {
  it('poll handle → done với objectKey `pdf/<kind>/<id>.pdf` + renderMs + finishedAt', async () => {
    const a = app();
    const auth = { authorization: 'Bearer ' + token() };
    const created = await a.inject({ method: 'POST', url: BASE + '/pdf/v1/jobs', headers: auth, payload: jobBody() });
    const { id, createdAt } = created.json();

    // async settle — poll một lúc (fake renderer gần-tức-thời)
    for (let i = 0; i < 20; i++) {
      const got = await a.inject({ method: 'GET', url: `${BASE}/pdf/v1/jobs/${id}`, headers: auth });
      const j = got.json();
      if (j.status === 'done') {
        expect(j.objectKey).toBe(`pdf/exam-report/${id}.pdf`);
        expect(j.renderMs).toBeGreaterThanOrEqual(0);
        expect(Number.isInteger(j.renderMs)).toBe(true);
        expect(j.finishedAt).not.toBeNull();
        expect(new Date(j.finishedAt).getTime()).toBeGreaterThanOrEqual(new Date(createdAt).getTime());
        await a.close();
        return;
      }
      expect(j.status).toBe('queued'); // không bao giờ thấy trạng thái lạ
      await new Promise((r) => setTimeout(r, 25));
    }
    await a.close();
    throw new Error('job không done sau 500ms — fake renderer phải gần-tức-thời');
  });

  it('id hợp lệ nhưng không tồn tại → 404 NOT_FOUND envelope; id sai định dạng → 400', async () => {
    const a = app();
    const auth = { authorization: 'Bearer ' + token() };
    const ghost = await a.inject({ method: 'GET', url: BASE + '/pdf/v1/jobs/00000000-0000-4000-8000-000000000000', headers: auth });
    expect(ghost.statusCode).toBe(404);
    expect(ghost.json().error.code).toBe('NOT_FOUND');

    const badId = await a.inject({ method: 'GET', url: BASE + '/pdf/v1/jobs/not-a-uuid', headers: auth });
    expect(badId.statusCode).toBe(400);
    expect(badId.json().error.code).toBe('VALIDATION_ERROR');
    await a.close();
  });
});

// ─── Pdf render domain: GET /pdf/v1/jobs/:id/download (presigned URL giả) ───
describe('download presigned-giả', () => {
  it('job done → 200 {objectKey, url, expiresIn:300}; url chứa objectKey + signature', async () => {
    const a = app();
    const auth = { authorization: 'Bearer ' + token() };
    const created = await a.inject({ method: 'POST', url: BASE + '/pdf/v1/jobs', headers: auth, payload: jobBody() });
    const { id } = created.json();
    await waitForDone(a, id, auth);

    const dl = await a.inject({ method: 'GET', url: `${BASE}/pdf/v1/jobs/${id}/download`, headers: auth });
    expect(dl.statusCode).toBe(200);
    const body = dl.json();
    expect(body.objectKey).toBe(`pdf/exam-report/${id}.pdf`);
    expect(body.expiresIn).toBe(300);
    expect(body.url).toContain(body.objectKey);
    expect(body.url).toMatch(/X-Expires=300&X-Signature=[0-9a-f]{32}/);
    // deterministic — cùng objectKey → cùng URL (test-stable)
    const again = await a.inject({ method: 'GET', url: `${BASE}/pdf/v1/jobs/${id}/download`, headers: auth });
    expect(again.json().url).toBe(body.url);
    await a.close();
  });

  it('job chưa render xong → 409 JOB_NOT_READY envelope (dùng renderDelayMs để quan sát queued)', async () => {
    const a = app(400); // hoãn fake render — cửa sổ queued đủ dài cho assert
    const auth = { authorization: 'Bearer ' + token() };
    const created = await a.inject({ method: 'POST', url: BASE + '/pdf/v1/jobs', headers: auth, payload: jobBody() });
    const { id } = created.json();

    const early = await a.inject({ method: 'GET', url: `${BASE}/pdf/v1/jobs/${id}/download`, headers: auth });
    expect(early.statusCode).toBe(409);
    expect(early.json().error.code).toBe('JOB_NOT_READY');
    expect(early.json().error.details).toEqual({ status: 'queued' });
    await a.close();
  });

  it('id không tồn tại → 404; id sai định dạng → 400', async () => {
    const a = app();
    const auth = { authorization: 'Bearer ' + token() };
    const ghost = await a.inject({ method: 'GET', url: BASE + '/pdf/v1/jobs/00000000-0000-4000-8000-000000000000/download', headers: auth });
    expect(ghost.statusCode).toBe(404);
    expect(ghost.json().error.code).toBe('NOT_FOUND');

    const badId = await a.inject({ method: 'GET', url: BASE + '/pdf/v1/jobs/not-a-uuid/download', headers: auth });
    expect(badId.statusCode).toBe(400);
    expect(badId.json().error.code).toBe('VALIDATION_ERROR');
    await a.close();
  });
});

// ─── Pure helpers — quy ước object key + presign giả ───
describe('objectKeyFor + fakePresignedUrl (pure)', () => {
  it('objectKeyFor: pdf/<kind>/<id>.pdf', () => {
    expect(objectKeyFor({ id: 'abc', kind: 'exam-report' })).toBe('pdf/exam-report/abc.pdf');
  });

  it('fakePresignedUrl: deterministic + TTL 300', () => {
    const a = fakePresignedUrl('pdf/exam-report/x.pdf');
    const b = fakePresignedUrl('pdf/exam-report/x.pdf');
    expect(a).toEqual(b);
    expect(a.url).toContain('pdf/exam-report/x.pdf');
    expect(a.expiresIn).toBe(300);
  });
});

async function waitForDone(a: ReturnType<typeof app>, id: string, auth: { authorization: string }): Promise<void> {
  for (let i = 0; i < 20; i++) {
    const got = await a.inject({ method: 'GET', url: `${BASE}/pdf/v1/jobs/${id}`, headers: auth });
    if (got.json().status === 'done') return;
    await new Promise((r) => setTimeout(r, 25));
  }
  throw new Error('job không done sau 500ms — fake renderer phải gần-tức-thời');
}
