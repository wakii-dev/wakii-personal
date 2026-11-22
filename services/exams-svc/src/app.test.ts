// app.test.ts — convention smoke tests (health shape conventions/02, error envelope
// conventions/04, JWT guard conventions/08 rule 4 — pattern pdf-svc) + domain:
// GET /forms/:id (mock data QUA FormCache, student view strip server-only answers),
// submit durable-accept (202 + handle, idempotent replay, 409 khác key), GET status
// pending → partial → scored (mock mode 2-phase timer; DB mode: submit.contract
// .test.ts trên postgres thật).
import jwt from 'jsonwebtoken';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildApp } from './app.js';
import { loadEnv } from './env.js';
import { AttemptsRepo, mockAttemptId } from './attempts.repo.js';
import { FormCache } from './forms.cache.js';
import { MOCK_FORMS, findForm } from './forms.data.js';

const SECRET = 'test-secret-not-real-32chars-xxxxxxx';
const env = loadEnv({
  PORT: '3004',
  JWT_SECRET: SECRET,
  LOG_LEVEL: 'warn',
  EXAMS_SCORING_DELAY_MS: '5',
  EXAMS_AI_DELAY_MS: '5',
});

const FORM_ID = MOCK_FORMS[0].id;
const ATTEMPT_ID = mockAttemptId(FORM_ID);
const BASE = '/api/exams';
const UUID = '11111111-1111-4111-8111-111111111111';

function token(overrides: Record<string, unknown> = {}): string {
  // iss mặc định 'auth-mock' (v2 pin §1) — token thật từ auth-svc luôn mang iss.
  return jwt.sign({ sub: UUID, email: 'alice@demo.local', roles: ['student'], iss: 'auth-mock', ...overrides }, SECRET, { expiresIn: '5m' });
}

const AUTH = { authorization: 'Bearer ' + token() };

function makeForms(): FormCache {
  return new FormCache(async (formId) => findForm(formId) ?? null);
}

function makeApp(scoringDelayMs = 5, aiDelayMs = 5) {
  const repo = new AttemptsRepo({ scoringDelayMs, aiDelayMs });
  repo.seedForForms(MOCK_FORMS);
  return buildApp({ env, repo, forms: makeForms(), readiness: async () => undefined });
}

// submit body đúng theo form mock: 4 câu exact + 1 record-audio (để AI phase)
const CORRECT_ANSWERS = [
  { questionUuid: '11111111-1111-4111-8111-000000000001', value: 'a' },
  { questionUuid: '11111111-1111-4111-8111-000000000002', value: ['a', 'b', 'd'] },
  {
    questionUuid: '11111111-1111-4111-8111-000000000003',
    value: [
      { statementId: 'st-1', value: 'true' },
      { statementId: 'st-2', value: 'not-given' },
    ],
  },
  { questionUuid: '11111111-1111-4111-8111-000000000004', value: [{ blankId: 'b1', text: '  Communication ' }] },
  { questionUuid: '11111111-1111-4111-8111-000000000005', value: { audioRef: 'audio/demo-1.webm' } },
];

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

afterEach(() => {
  vi.useRealTimers();
});

describe('health (conventions/02)', () => {
  it('healthz returns {"status":"ok"} — naked + mirror (rule 6)', async () => {
    const a = makeApp();
    const naked = await a.inject({ method: 'GET', url: '/healthz' });
    expect(naked.statusCode).toBe(200);
    expect(naked.json()).toEqual({ status: 'ok' });
    const mirror = await a.inject({ method: 'GET', url: BASE + '/healthz' });
    expect(mirror.statusCode).toBe(200);
    await a.close();
  });

  it('readyz 200 khi store đã seed; unseeded store → 503 DEPENDENCY_DOWN', async () => {
    const a = makeApp();
    const ok = await a.inject({ method: 'GET', url: '/readyz' });
    expect(ok.statusCode).toBe(200);
    await a.close();

    const emptyRepo = new AttemptsRepo({ scoringDelayMs: 0, aiDelayMs: 0 });
    const b = buildApp({
      env,
      repo: emptyRepo,
      forms: makeForms(),
      readiness: async () => {
        throw new Error('attempts store chưa seed');
      },
    });
    const down = await b.inject({ method: 'GET', url: '/readyz' });
    expect(down.statusCode).toBe(503);
    expect(down.json().error.code).toBe('DEPENDENCY_DOWN');
    await b.close();
  });
});

describe('JWT guard (conventions/08 rule 4)', () => {
  it('missing token → 401 envelope; bad token → 401', async () => {
    const a = makeApp();
    const noToken = await a.inject({ method: 'GET', url: `${BASE}/v1/forms/${FORM_ID}` });
    expect(noToken.statusCode).toBe(401);
    expect(noToken.json().error.code).toBe('UNAUTHORIZED');

    const bad = await a.inject({
      method: 'GET',
      url: `${BASE}/v1/forms/${FORM_ID}`,
      headers: { authorization: 'Bearer not-a-jwt' },
    });
    expect(bad.statusCode).toBe(401);
    await a.close();
  });

  it('dual-issuer (token-contract §6 T3b): iss=wakii-auth (S2 /api/auth/v1/*) → 200; iss lạ → 401', async () => {
    const a = makeApp();
    const wakii = await a.inject({
      method: 'GET',
      url: `${BASE}/v1/forms/${FORM_ID}`,
      headers: { authorization: 'Bearer ' + token({ iss: 'wakii-auth' }) },
    });
    expect(wakii.statusCode).toBe(200);

    const wrong = await a.inject({
      method: 'GET',
      url: `${BASE}/v1/forms/${FORM_ID}`,
      headers: { authorization: 'Bearer ' + token({ iss: 'not-a-known-issuer' }) },
    });
    expect(wrong.statusCode).toBe(401);
    expect(wrong.json().error.code).toBe('UNAUTHORIZED');
    await a.close();
  });
});

describe('GET /v1/forms/:formId (mock data — T1 question schema v1)', () => {
  it('trả form + sections + questions student-view', async () => {
    const a = makeApp();
    const res = await a.inject({ method: 'GET', url: `${BASE}/v1/forms/${FORM_ID}`, headers: AUTH });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.id).toBe(FORM_ID);
    expect(body.questionCount).toBe(5);
    expect(body.mockAttemptId).toBe(ATTEMPT_ID);
    const questions = body.sections.flatMap((s: { questions: unknown[] }) => s.questions);
    expect(questions).toHaveLength(5);
    // mỗi question mang semantic + rendererId + scorerKind (schema v1 registry)
    for (const q of questions) {
      expect(typeof (q as { semantic: string }).semantic).toBe('string');
      expect(typeof (q as { rendererId: string }).rendererId).toBe('string');
      expect(typeof (q as { scorerKind: string }).scorerKind).toBe('string');
    }
    await a.close();
  });

  it('KHÔNG leak server-only answer fields (schema v1 §21.3 strip rule)', async () => {
    const a = makeApp();
    const res = await a.inject({ method: 'GET', url: `${BASE}/v1/forms/${FORM_ID}`, headers: AUTH });
    const raw = res.body;
    expect(raw).not.toContain('correctOptions');
    expect(raw).not.toContain('correctAnswers');
    expect(raw).not.toContain('correctAnswer');
    expect(raw).not.toContain('correctBlankAnswers');
    await a.close();
  });

  it('404 form lạ → envelope NOT_FOUND', async () => {
    const a = makeApp();
    const res = await a.inject({ method: 'GET', url: BASE + '/v1/forms/nope', headers: AUTH });
    expect(res.statusCode).toBe(404);
    expect(res.json().error.code).toBe('NOT_FOUND');
    expect(res.json().error.requestId).toBeTruthy();
    await a.close();
  });
});

describe('POST /v1/attempts — create attempt (T4 flow thật)', () => {
  it('201 status open + attemptId → submit được trên attempt vừa tạo', async () => {
    const a = makeApp(60_000, 60_000);
    const created = await a.inject({
      method: 'POST',
      url: `${BASE}/v1/attempts`,
      headers: AUTH,
      body: { formId: FORM_ID },
    });
    expect(created.statusCode).toBe(201);
    const body = created.json();
    expect(body.status).toBe('open');
    expect(body.formId).toBe(FORM_ID);
    expect(body.userId).toBe(UUID);
    expect(body.submissionId).toBeNull();

    const submitted = await a.inject({
      method: 'POST',
      url: `${BASE}/v1/attempts/${body.attemptId}/submit`,
      headers: AUTH,
      body: { idempotencyKey: '22222222-2222-4222-8222-222222222222', answers: CORRECT_ANSWERS },
    });
    expect(submitted.statusCode).toBe(202);
    expect(submitted.json().status).toBe('pending');
    await a.close();
  });

  it('form lạ → 404 NOT_FOUND; thiếu formId → 400', async () => {
    const a = makeApp();
    const badForm = await a.inject({
      method: 'POST',
      url: `${BASE}/v1/attempts`,
      headers: AUTH,
      body: { formId: 'khong-ton-tai' },
    });
    expect(badForm.statusCode).toBe(404);
    expect(badForm.json().error.code).toBe('NOT_FOUND');

    const noBody = await a.inject({ method: 'POST', url: `${BASE}/v1/attempts`, headers: AUTH, body: {} });
    expect(noBody.statusCode).toBe(400);
    expect(noBody.json().error.code).toBe('VALIDATION_ERROR');
    await a.close();
  });
});

describe('POST /v1/attempts/:attemptId/submit — durable-accept (202 + handle)', () => {
  it('202 + submissionId, KHÔNG trả score; status ban đầu pending', async () => {
    const a = makeApp(60_000, 60_000); // giữ pending đủ lâu để assert
    const res = await a.inject({
      method: 'POST',
      url: `${BASE}/v1/attempts/${ATTEMPT_ID}/submit`,
      headers: AUTH,
      body: { idempotencyKey: UUID, answers: CORRECT_ANSWERS },
    });
    expect(res.statusCode).toBe(202);
    const body = res.json();
    expect(body.attemptId).toBe(ATTEMPT_ID);
    expect(body.submissionId).toBeTruthy();
    expect(body.status).toBe('pending');
    expect(body.result).toBeNull(); // §3.5: 202 KHÔNG BAO GIỜ trả score
    await a.close();
  });

  it('replay CÙNG idempotencyKey → 202 cùng submissionId (idempotent)', async () => {
    const a = makeApp(60_000, 60_000);
    const body = { idempotencyKey: UUID, answers: CORRECT_ANSWERS };
    const r1 = await a.inject({ method: 'POST', url: `${BASE}/v1/attempts/${ATTEMPT_ID}/submit`, headers: AUTH, body });
    const r2 = await a.inject({ method: 'POST', url: `${BASE}/v1/attempts/${ATTEMPT_ID}/submit`, headers: AUTH, body });
    expect(r1.statusCode).toBe(202);
    expect(r2.statusCode).toBe(202);
    expect(r2.json().submissionId).toBe(r1.json().submissionId);
    await a.close();
  });

  it('KHÁC idempotencyKey sau khi submit → 409 CONFLICT envelope', async () => {
    const a = makeApp(60_000, 60_000);
    const r1 = await a.inject({
      method: 'POST',
      url: `${BASE}/v1/attempts/${ATTEMPT_ID}/submit`,
      headers: AUTH,
      body: { idempotencyKey: UUID, answers: CORRECT_ANSWERS },
    });
    expect(r1.statusCode).toBe(202);
    const otherKey = '22222222-2222-4222-8222-222222222222';
    const r2 = await a.inject({
      method: 'POST',
      url: `${BASE}/v1/attempts/${ATTEMPT_ID}/submit`,
      headers: AUTH,
      body: { idempotencyKey: otherKey, answers: CORRECT_ANSWERS },
    });
    expect(r2.statusCode).toBe(409);
    expect(r2.json().error.code).toBe('CONFLICT');
    await a.close();
  });

  it('thiếu idempotencyKey → 400 VALIDATION_ERROR; attempt lạ → 404', async () => {
    const a = makeApp(60_000, 60_000);
    const noKey = await a.inject({
      method: 'POST',
      url: `${BASE}/v1/attempts/${ATTEMPT_ID}/submit`,
      headers: AUTH,
      body: { answers: [] },
    });
    expect(noKey.statusCode).toBe(400);
    expect(noKey.json().error.code).toBe('VALIDATION_ERROR');

    const unknown = await a.inject({
      method: 'POST',
      url: `${BASE}/v1/attempts/99999999-9999-4999-8999-999999999999/submit`,
      headers: AUTH,
      body: { idempotencyKey: UUID },
    });
    expect(unknown.statusCode).toBe(404);
    expect(unknown.json().error.code).toBe('NOT_FOUND');
    await a.close();
  });
});

describe('GET /v1/attempts/:attemptId — status lifecycle pending → partial → scored', () => {
  it('đi đủ 4 trạng thái; scored có result + rawScore (4 exact + 1 AI)', async () => {
    const a = makeApp(50, 50); // phase1 @+50ms, phase2 @+100ms — cửa sổ assert thoải mái
    const open = await a.inject({ method: 'GET', url: `${BASE}/v1/attempts/${ATTEMPT_ID}`, headers: AUTH });
    expect(open.json().status).toBe('open');

    await a.inject({
      method: 'POST',
      url: `${BASE}/v1/attempts/${ATTEMPT_ID}/submit`,
      headers: AUTH,
      body: { idempotencyKey: UUID, answers: CORRECT_ANSWERS },
    });

    // phase 1 sau 50ms — exact questions có điểm, AI pending → 'partial'
    await sleep(80);
    const partial = await a.inject({ method: 'GET', url: `${BASE}/v1/attempts/${ATTEMPT_ID}`, headers: AUTH });
    expect(partial.json().status).toBe('partial');
    expect(partial.json().result.rawScore).toBe(4);
    expect(partial.json().result.aiPending).toBe(true);

    // phase 2 sau +50ms nữa — AI xong → 'scored' + result đầy đủ
    await sleep(60);
    const scored = await a.inject({ method: 'GET', url: `${BASE}/v1/attempts/${ATTEMPT_ID}`, headers: AUTH });
    const body = scored.json();
    expect(body.status).toBe('scored');
    expect(body.scoredAt).toBeTruthy();
    expect(body.result.aiPending).toBe(false);
    expect(body.result.rawScore).toBe(5);
    expect(body.result.perQuestion).toHaveLength(5);
    for (const q of body.result.perQuestion) {
      expect(q.score).toBe(1);
      expect(q.correct).toBe(true);
    }
    await a.close();
  });

  it('sai đáp án → scored với điểm thấp hơn (normalized-compare vẫn đúng blank)', async () => {
    const a = makeApp(1, 1);
    await a.inject({
      method: 'POST',
      url: `${BASE}/v1/attempts/${ATTEMPT_ID}/submit`,
      headers: AUTH,
      body: {
        idempotencyKey: UUID,
        answers: [
          { questionUuid: '11111111-1111-4111-8111-000000000001', value: 'b' }, // sai
          { questionUuid: '11111111-1111-4111-8111-000000000004', value: [{ blankId: 'b1', text: 'COMMUNICATION' }] }, // đúng qua normalize
        ],
      },
    });
    await sleep(30);
    const res = await a.inject({ method: 'GET', url: `${BASE}/v1/attempts/${ATTEMPT_ID}`, headers: AUTH });
    expect(res.json().result.rawScore).toBe(2); // blank normalized + AI; single-choice sai
    await a.close();
  });

  it('404 attempt lạ → envelope NOT_FOUND', async () => {
    const a = makeApp();
    const res = await a.inject({
      method: 'GET',
      url: `${BASE}/v1/attempts/99999999-9999-4999-8999-999999999999`,
      headers: AUTH,
    });
    expect(res.statusCode).toBe(404);
    expect(res.json().error.code).toBe('NOT_FOUND');
    await a.close();
  });
});
