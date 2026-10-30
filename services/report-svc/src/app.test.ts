// app.test.ts — convention smoke tests: health shape (conventions/02), error envelope
// (conventions/04), JWT guard (conventions/08 rule 4) with an in-memory repo fake
// (no real database needed) — pattern ai-grading-svc — plus the reporting domain:
// idempotent ingest (fact_attempts) + daily KPIs (rollup_daily).
import jwt from 'jsonwebtoken';
import { describe, expect, it } from 'vitest';
import { buildApp } from './app.js';
import { loadEnv } from './env.js';
import { MemoryReportRepo } from './repo.memory.js';
import { rollupDay } from './repo.js';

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

const BASE = '/api/report-svc';

function app() {
  return buildApp({ env, repo: new MemoryReportRepo() });
}

// Deterministic fixtures — UUIDs fixed, instants UTC-anchored (day math is TZ-safe).
const USER_A = '21111111-1111-4111-8111-111111111111';
const USER_B = '31111111-1111-4111-8111-111111111111';
const ATTEMPT_1 = '41111111-1111-4111-8111-111111111111';
const ATTEMPT_2 = '51111111-1111-4111-8111-111111111111';
const ATTEMPT_3 = '61111111-1111-4111-8111-111111111111';
const EVENT_1 = '71111111-1111-4111-8111-111111111111';
const EVENT_2 = '81111111-1111-4111-8111-111111111111';
const EVENT_3 = '91111111-1111-4111-8111-111111111111';
const DAY = '2026-10-30';

function factBody(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    eventId: EVENT_1,
    attemptId: ATTEMPT_1,
    userId: USER_A,
    status: 'completed',
    score: 80,
    passed: true,
    durationMs: 1200,
    occurredAt: DAY + 'T10:00:00Z',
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
      ingest: async () => ({ accepted: true, day: DAY }),
      kpisForDay: async () => ({ day: DAY, attempts: 0, uniqueUsers: 0, completedAttempts: 0, avgScore: null, passRate: null, avgDurationMs: null }),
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
  it('no token → 401 UNAUTHORIZED envelope on both domain routes (the service blocks, not the gateway)', async () => {
    const a = app();
    // ingest gửi body hợp lệ — để body validation pass, chặn phải là JWT guard (401),
    // không phải 400 VALIDATION_ERROR chạy trước (fastify validate ở preValidation)
    const noAuthIngest = await a.inject({ method: 'POST', url: BASE + '/report/v1/ingest', payload: factBody() });
    expect(noAuthIngest.statusCode).toBe(401);
    expect(noAuthIngest.json().error.code).toBe('UNAUTHORIZED');
    expect(noAuthIngest.json().error).toHaveProperty('requestId');

    const noAuthKpis = await a.inject({ method: 'GET', url: BASE + '/report/v1/kpis?day=' + DAY });
    expect(noAuthKpis.statusCode).toBe(401);
    expect(noAuthKpis.json().error.code).toBe('UNAUTHORIZED');
    await a.close();
  });

  it('unknown route → 404 NOT_FOUND envelope', async () => {
    const a = app();
    const res = await a.inject({ method: 'GET', url: BASE + '/does-not-exist', headers: { authorization: 'Bearer ' + token() } });
    expect(res.statusCode).toBe(404);
    expect(res.json().error.code).toBe('NOT_FOUND');
    await a.close();
  });

  it('dual-issuer (token-contract §6 T3b): iss=wakii-auth (S2) → 201; iss lạ → 401', async () => {
    const a = app();
    const wakii = await a.inject({
      method: 'POST',
      url: BASE + '/report/v1/ingest',
      headers: { authorization: 'Bearer ' + token({ iss: 'wakii-auth' }) },
      payload: factBody(),
    });
    expect(wakii.statusCode).toBe(201);

    const wrong = await a.inject({ method: 'GET', url: BASE + '/report/v1/kpis?day=' + DAY, headers: { authorization: 'Bearer ' + token({ iss: 'not-a-known-issuer' }) } });
    expect(wrong.statusCode).toBe(401);
    expect(wrong.json().error.code).toBe('UNAUTHORIZED');
    await a.close();
  });
});

// ─── Reporting domain: POST /report/v1/ingest (fact_attempts, idempotent) ───
describe('ingest idempotent', () => {
  it('first ingest → 201 accepted + day = UTC bucket của occurredAt', async () => {
    const a = app();
    const res = await a.inject({
      method: 'POST',
      url: BASE + '/report/v1/ingest',
      headers: { authorization: 'Bearer ' + token() },
      payload: factBody(),
    });
    expect(res.statusCode).toBe(201);
    expect(res.json()).toEqual({ status: 'accepted', day: DAY });
    await a.close();
  });

  it('same eventId lần 2 → 200 duplicate — KHÔNG double count (khóa idempotency envelope id)', async () => {
    const a = app();
    const auth = { authorization: 'Bearer ' + token() };
    const first = await a.inject({ method: 'POST', url: BASE + '/report/v1/ingest', headers: auth, payload: factBody() });
    expect(first.statusCode).toBe(201);
    // replay with a DIFFERENT payload but the same eventId — first write wins
    const replay = await a.inject({ method: 'POST', url: BASE + '/report/v1/ingest', headers: auth, payload: factBody({ score: 90 }) });
    expect(replay.statusCode).toBe(200);
    expect(replay.json()).toEqual({ status: 'duplicate', day: DAY });

    const kpis = await a.inject({ method: 'GET', url: BASE + '/report/v1/kpis?day=' + DAY, headers: auth });
    expect(kpis.json().attempts).toBe(1);
    expect(kpis.json().avgScore).toBe(80); // replayed score 90 KHÔNG ghi đè
    await a.close();
  });

  it('eventId khác + cùng attemptId → 2 facts (attempts=2, uniqueUsers=1)', async () => {
    const a = app();
    const auth = { authorization: 'Bearer ' + token() };
    await a.inject({ method: 'POST', url: BASE + '/report/v1/ingest', headers: auth, payload: factBody() });
    await a.inject({
      method: 'POST',
      url: BASE + '/report/v1/ingest',
      headers: auth,
      payload: factBody({ eventId: EVENT_2, attemptId: ATTEMPT_1, score: 70, passed: false, occurredAt: DAY + 'T23:59:59Z' }),
    });
    const kpis = await a.inject({ method: 'GET', url: BASE + '/report/v1/kpis?day=' + DAY, headers: auth });
    expect(kpis.json().attempts).toBe(2);
    expect(kpis.json().uniqueUsers).toBe(1);
    expect(kpis.json().avgScore).toBe(75);
    await a.close();
  });

  it('ngày ranh giới UTC: 23:59Z cùng day, 00:30Z hôm sau → day khác', async () => {
    const a = app();
    const auth = { authorization: 'Bearer ' + token() };
    const before = await a.inject({ method: 'POST', url: BASE + '/report/v1/ingest', headers: auth, payload: factBody() });
    const after = await a.inject({
      method: 'POST',
      url: BASE + '/report/v1/ingest',
      headers: auth,
      payload: factBody({ eventId: EVENT_2, occurredAt: '2026-10-31T00:30:00Z' }),
    });
    expect(before.json().day).toBe('2026-10-30');
    expect(after.json().day).toBe('2026-10-31');
    await a.close();
  });

  it('thiếu field bắt buộc → 400 VALIDATION_ERROR; occurredAt sai format → 400; score ngoài [0,100] → 400', async () => {
    const a = app();
    const auth = { authorization: 'Bearer ' + token() };
    const missing = await a.inject({ method: 'POST', url: BASE + '/report/v1/ingest', headers: auth, payload: { eventId: EVENT_1 } });
    expect(missing.statusCode).toBe(400);
    expect(missing.json().error.code).toBe('VALIDATION_ERROR');

    const badTime = await a.inject({
      method: 'POST',
      url: BASE + '/report/v1/ingest',
      headers: auth,
      payload: factBody({ occurredAt: 'not-a-date' }),
    });
    expect(badTime.statusCode).toBe(400);
    expect(badTime.json().error.code).toBe('VALIDATION_ERROR');

    const badScore = await a.inject({
      method: 'POST',
      url: BASE + '/report/v1/ingest',
      headers: auth,
      payload: factBody({ eventId: EVENT_2, score: 120 }),
    });
    expect(badScore.statusCode).toBe(400);
    expect(badScore.json().error.code).toBe('VALIDATION_ERROR');
    await a.close();
  });
});

// ─── Reporting domain: GET /report/v1/kpis?day= (rollup_daily) ───
describe('kpis daily rollup', () => {
  it('aggregation: 3 facts (2 completed có score, 1 abandoned) → attempts/uniqueUsers/completed/avgScore/passRate/avgDurationMs đúng', async () => {
    const a = app();
    const auth = { authorization: 'Bearer ' + token() };
    const ingest = (payload: Record<string, unknown>) =>
      a.inject({ method: 'POST', url: BASE + '/report/v1/ingest', headers: auth, payload });
    await ingest(factBody({ score: 80, passed: true, durationMs: 1200 })); // user A completed
    await ingest(factBody({ eventId: EVENT_2, attemptId: ATTEMPT_2, userId: USER_B, score: 90, passed: true, durationMs: 1800 })); // user B completed
    // abandoned KHÔNG có score/passed — override undefined để payload OMIT field
    // (JSON.stringify bỏ undefined; ajv coerceTypes sẽ đổi null → 0, không gửi null)
    await ingest(
      factBody({ eventId: EVENT_3, attemptId: ATTEMPT_3, userId: USER_B, status: 'abandoned', score: undefined, passed: undefined, durationMs: 300, occurredAt: DAY + 'T14:30:00Z' }),
    ); // user B abandoned

    const res = await a.inject({ method: 'GET', url: BASE + '/report/v1/kpis?day=' + DAY, headers: auth });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({
      day: DAY,
      attempts: 3,
      uniqueUsers: 2,
      completedAttempts: 2,
      avgScore: 85, // (80 + 90) / 2 — abandoned không có score
      passRate: 1, // 2/2 completed đều passed
      avgDurationMs: (1200 + 1800 + 300) / 3,
    });
    await a.close();
  });

  it('passRate với completed chưa pass: 1 passed / 2 completed → 0.5', async () => {
    const a = app();
    const auth = { authorization: 'Bearer ' + token() };
    await a.inject({ method: 'POST', url: BASE + '/report/v1/ingest', headers: auth, payload: factBody({ passed: true }) });
    await a.inject({
      method: 'POST',
      url: BASE + '/report/v1/ingest',
      headers: auth,
      payload: factBody({ eventId: EVENT_2, attemptId: ATTEMPT_2, userId: USER_B, score: 40, passed: false }),
    });
    const res = await a.inject({ method: 'GET', url: BASE + '/report/v1/kpis?day=' + DAY, headers: auth });
    expect(res.json().passRate).toBe(0.5);
    await a.close();
  });

  it('day rỗng → 200 zero-shaped KPIs (không 404); thiếu day → 400; day sai lịch → 400', async () => {
    const a = app();
    const auth = { authorization: 'Bearer ' + token() };
    const empty = await a.inject({ method: 'GET', url: BASE + '/report/v1/kpis?day=2027-01-01', headers: auth });
    expect(empty.statusCode).toBe(200);
    expect(empty.json()).toEqual({ day: '2027-01-01', attempts: 0, uniqueUsers: 0, completedAttempts: 0, avgScore: null, passRate: null, avgDurationMs: null });

    const noDay = await a.inject({ method: 'GET', url: BASE + '/report/v1/kpis', headers: auth });
    expect(noDay.statusCode).toBe(400);
    expect(noDay.json().error.code).toBe('VALIDATION_ERROR');

    const badShape = await a.inject({ method: 'GET', url: BASE + '/report/v1/kpis?day=30-10-2026', headers: auth });
    expect(badShape.statusCode).toBe(400);
    const badCalendar = await a.inject({ method: 'GET', url: BASE + '/report/v1/kpis?day=2026-13-45', headers: auth });
    expect(badCalendar.statusCode).toBe(400);
    await a.close();
  });
});

// ─── Pure aggregate (repo.rollupDay) — same math the pg impl mirrors in SQL ───
describe('rollupDay (pure)', () => {
  it('mảng rỗng → zero-shaped; null-safe trên score/passed/duration', () => {
    expect(rollupDay([], DAY)).toEqual({ day: DAY, attempts: 0, uniqueUsers: 0, completedAttempts: 0, avgScore: null, passRate: null, avgDurationMs: null });
  });
});
