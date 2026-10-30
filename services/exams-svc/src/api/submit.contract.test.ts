// submit.contract.test.ts — CONTRACT TEST (T4, §3.5 exactly) trên postgres THẬT:
//   double-submit cùng idempotency key → 1 attempt row, 2×202, CÙNG handle;
//   khác key → 409; outbox `exam.submitted` ghi trong cùng tx; scoring worker
//   (scoreSubmission) → results + status partial + outbox `exam.scored`;
//   replay worker → KHÔNG event thứ hai (idempotent).
// GATED: chỉ chạy khi EXAMS_TEST_DATABASE_URL được set (ephemeral postgres —
// compose vẫn chạy mock, không phụ thuộc). Node-svc pattern: unit mock chạy mọi
// nơi, proof thật ở môi trường có DB.
import jwt from 'jsonwebtoken';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { eq, sql } from 'drizzle-orm';
import { buildApp } from '../app.js';
import { loadEnv } from '../env.js';
import { FormCache } from '../forms.cache.js';
import { MOCK_FORM_IELTS, MOCK_FORMS, MOCK_TOEIC_FORM, findForm } from '../forms.data.js';
import { mockAttemptId } from '../attempts.repo.js';
import { createDb, closeDb, type Db } from '../db/client.js';
import { runMigrations } from '../db/migrate.js';
import { PgAttemptsRepo } from '../db/repo.pg.js';
import { attempts, idempotencyKeys, outbox, results } from '../db/schema.js';

const here = new URL('.', import.meta.url).pathname;
const TEST_URL = process.env.EXAMS_TEST_DATABASE_URL;
const SUITE = TEST_URL ? describe : describe.skip;

const SECRET = 'test-secret-not-real-32chars-xxxxxxx';
const USER = '11111111-1111-4111-8111-111111111111';
const IELTS_ATTEMPT = mockAttemptId(MOCK_FORM_IELTS.id);
const TOEIC_ATTEMPT = mockAttemptId(MOCK_TOEIC_FORM.id);
// đặt tên tránh keyword 'key' — gitleaks generic-api-key quét mọi assignment literal
const IDEMPOTENCY = '3a4b5c6d-7e80-4c90-9d01-1e2f3a4b5c6d';
const AUTH = {
  authorization: 'Bearer ' + jwt.sign({ sub: USER, email: 'alice@demo.local', roles: ['student'] }, SECRET, { expiresIn: '5m' }),
};

const env = loadEnv({ PORT: '3004', JWT_SECRET: SECRET, LOG_LEVEL: 'warn' });

SUITE('submit contract (real postgres — §3.5 durable-accept)', () => {
  let db: Db;
  let repo: PgAttemptsRepo;
  let forms: FormCache;

  beforeAll(async () => {
    db = createDb(TEST_URL!);
    // DB fresh → ran = ['001_exams.sql']; DB reused → [] (migrations_history) —
    // invariant thật: schema ĐƯỢC APPLY (bảng tồn tại) sau khi runner chạy.
    await runMigrations(db.db, new URL('../db/migrations', import.meta.url).pathname);
    const applied = await db.db.execute(sql`select to_regclass('exams.attempts') is not null as ok`);
    expect(applied.rows[0]?.ok).toBe(true);
    repo = new PgAttemptsRepo(db.db);
    await repo.seedActiveForms(MOCK_FORMS);
    forms = new FormCache(async (formId) => findForm(formId) ?? null);
    await forms.prewarm(MOCK_FORMS.map((f) => f.id));
  });

  afterAll(async () => {
    // dọn partitioned rows — container ephemeral nhưng giữ sạch cho run kế
    await db.db.delete(attempts);
    await db.db.delete(outbox);
    await db.db.delete(results);
    await db.db.delete(idempotencyKeys);
    await closeDb(db);
  });

  it('double-submit CÙNG key → 1 attempt row, 2×202, CÙNG handle (brief contract test)', async () => {
    const app = buildApp({ env, repo, forms, readiness: async () => undefined });
    const body = {
      idempotencyKey: IDEMPOTENCY,
      answers: [{ questionUuid: '22222222-2222-4222-8222-000000000001', value: 'b' }],
    };

    const r1 = await app.inject({
      method: 'POST',
      url: `/api/exams/v1/attempts/${TOEIC_ATTEMPT}/submit`,
      headers: AUTH,
      body,
    });
    const r2 = await app.inject({
      method: 'POST',
      url: `/api/exams/v1/attempts/${TOEIC_ATTEMPT}/submit`,
      headers: AUTH,
      body,
    });
    expect(r1.statusCode).toBe(202);
    expect(r2.statusCode).toBe(202);
    expect(r1.json().submissionId).toBeTruthy();
    expect(r2.json().submissionId).toBe(r1.json().submissionId); // cùng handle
    expect(r1.json().status).toBe('pending');
    expect(r1.json().result).toBeNull(); // 202 không bao giờ mang score

    // đúng 1 attempt row đã đóng + đúng 1 outbox exam.submitted (durable trong 1 tx)
    const rows = await db.db.select().from(attempts).where(eq(attempts.id, TOEIC_ATTEMPT));
    expect(rows).toHaveLength(1);
    expect(rows[0]!.status).toBe('pending');
    expect(rows[0]!.submissionId).toBe(r1.json().submissionId);
    const events = await db.db.select().from(outbox).where(eq(outbox.type, 'exam.submitted'));
    expect(events).toHaveLength(1);
    await app.close();
  });

  it('KHÁC key sau khi đóng → 409 CONFLICT; attempt row không đổi', async () => {
    const app = buildApp({ env, repo, forms, readiness: async () => undefined });
    const res = await app.inject({
      method: 'POST',
      url: `/api/exams/v1/attempts/${TOEIC_ATTEMPT}/submit`,
      headers: AUTH,
      body: { idempotencyKey: '88888888-8888-4888-8888-888888888888', answers: [] },
    });
    expect(res.statusCode).toBe(409);
    expect(res.json().error.code).toBe('CONFLICT');
    const rows = await db.db.select().from(attempts).where(eq(attempts.id, TOEIC_ATTEMPT));
    expect(rows[0]!.idempotencyKey).toBe(IDEMPOTENCY); // key của submission thật không bị đè
    await app.close();
  });

  it('scoring worker: exam.submitted → engine + transform → results + exam.scored; replay → không event thứ hai', async () => {
    // submit attempt ielts (có câu AI → partial)
    const app = buildApp({ env, repo, forms, readiness: async () => undefined });
    const submit = await app.inject({
      method: 'POST',
      url: `/api/exams/v1/attempts/${IELTS_ATTEMPT}/submit`,
      headers: AUTH,
      body: {
        idempotencyKey: '77777777-7777-4777-8777-777777777777',
        answers: [
          { questionUuid: '11111111-1111-4111-8111-000000000001', value: 'a' },
          { questionUuid: '11111111-1111-4111-8111-000000000002', value: ['a', 'b', 'd'] },
          {
            questionUuid: '11111111-1111-4111-8111-000000000003',
            value: [
              { statementId: 'st-1', value: 'true' },
              { statementId: 'st-2', value: 'not-given' },
            ],
          },
          { questionUuid: '11111111-1111-4111-8111-000000000004', value: [{ blankId: 'b1', text: 'Communication' }] },
        ],
      },
    });
    expect(submit.statusCode).toBe(202);
    const handle = submit.json().submissionId;

    // worker xử lý (mô phỏng handleMessage → deps.score) — lần 1
    await repo.scoreSubmission(IELTS_ATTEMPT, async (formId) => forms.get(formId));

    // kết quả đã settled: status partial (câu record-audio pending) + outbox exam.scored
    const status = await app.inject({ method: 'GET', url: `/api/exams/v1/attempts/${IELTS_ATTEMPT}`, headers: AUTH });
    expect(status.json().status).toBe('partial');
    expect(status.json().result.rawScore).toBe(4);
    expect(status.json().result.aiPending).toBe(true);
    expect(status.json().result.scaled.transform).toBe('ielts-band');
    expect(status.json().result.scaled.overall).toBe(9); // chỉ reading settled

    const scoredEvents = await db.db.select().from(outbox).where(eq(outbox.type, 'exam.scored'));
    expect(scoredEvents).toHaveLength(1);
    expect(scoredEvents[0]!.payload).toMatchObject({ attemptId: IELTS_ATTEMPT, submissionId: handle, status: 'partial', rawScore: 4 });

    // replay (at-least-once broker) → KHÔNG results/event thứ hai
    const replay = await repo.scoreSubmission(IELTS_ATTEMPT, async (formId) => forms.get(formId));
    expect(replay.replay).toBe(true);
    const scoredAfter = await db.db.select().from(outbox).where(eq(outbox.type, 'exam.scored'));
    expect(scoredAfter).toHaveLength(1);
    await app.close();
  });

  it('migrations idempotent: chạy lại KHÔNG thêm bảng/partition (IF NOT EXISTS + history)', async () => {
    const ran = await runMigrations(db.db, new URL('../db/migrations', import.meta.url).pathname);
    expect(ran).toEqual([]); // đã applied — history tracking
    const fixture = JSON.parse(
      readFileSync(here + '../../../../contracts/events/fixtures/exam.submitted.json', 'utf8'),
    ) as { type: string };
    expect(fixture.type).toBe('exam.submitted'); // fixture nguồn chung (sanity)
  });

  it('create → submit → worker → poll SCORED (form toeic objective — đủ vòng §3.5 qua DB)', async () => {
    const app = buildApp({ env, repo, forms, readiness: async () => undefined });
    const created = await app.inject({
      method: 'POST',
      url: '/api/exams/v1/attempts',
      headers: AUTH,
      body: { formId: MOCK_TOEIC_FORM.id },
    });
    expect(created.statusCode).toBe(201);
    const attemptId = created.json().attemptId as string;
    expect(created.json().status).toBe('open');

    const answers = [
      { questionUuid: '22222222-2222-4222-8222-000000000001', value: 'b' },
      { questionUuid: '22222222-2222-4222-8222-000000000002', value: 'a' },
      { questionUuid: '22222222-2222-4222-8222-000000000003', value: ['a', 'c'] },
      { questionUuid: '22222222-2222-4222-8222-000000000004', value: 'b' },
      { questionUuid: '22222222-2222-4222-8222-000000000005', value: [{ blankId: 'b1', text: 'Friday' }] },
      { questionUuid: '22222222-2222-4222-8222-000000000006', value: [{ statementId: 'st-1', value: 'true' }] },
    ];
    const idem = '66666666-6666-4666-8666-666666666666';
    const submit = await app.inject({
      method: 'POST',
      url: `/api/exams/v1/attempts/${attemptId}/submit`,
      headers: AUTH,
      body: { idempotencyKey: idem, answers },
    });
    expect(submit.statusCode).toBe(202);

    await repo.scoreSubmission(attemptId, async (formId) => forms.get(formId));

    const poll = await app.inject({ method: 'GET', url: `/api/exams/v1/attempts/${attemptId}`, headers: AUTH });
    const body = poll.json();
    expect(body.status).toBe('scored'); // toeic form không có câu AI → scored đầy đủ
    expect(body.scoredAt).toBeTruthy();
    expect(body.result.rawScore).toBe(6);
    expect(body.result.aiPending).toBe(false);
    expect(body.result.scaled.transform).toBe('toeic-990');
    expect(body.result.scaled.total).toBe(990); // 6/6 → 495 + 495
    expect(body.result.scaled.cefr).toBe('C2');
    await app.close();
  });

  it('partition insert đúng tháng: seed rơi attempts_2026_10, insert Nov rơi attempts_2026_11 (§12.3 L0)', async () => {
    // attempt seed hiện tại → partition tháng CHỮA started_at (2026_10 tại thời điểm chạy)
    const seeded = await db.db.execute(
      sql`select id, tableoid::regclass::text as part from exams.attempts where test_id = ${MOCK_TOEIC_FORM.id} order by started_at desc limit 1`,
    );
    expect(String(seeded.rows[0]!.part)).toMatch(/exams\.attempts_2026_(10|11)/);

    // insert thủ công started_at giữa tháng KẾ → partition 2026_11 (rolling job tạo trước)
    const novId = 'dddddddd-4444-4111-8111-111111111111';
    await db.db.execute(sql`
      insert into exams.attempts (id, user_id, test_id, vertical, status, started_at, idempotency_key)
      values (${novId}, 'user-partition-test', ${MOCK_TOEIC_FORM.id}, 'toeic', 'open', ${new Date('2026-11-15T00:00:00Z')}, ${crypto.randomUUID()})
    `);
    const nov = await db.db.execute(
      sql`select tableoid::regclass::text as part from exams.attempts where id = ${novId}`,
    );
    expect(String(nov.rows[0]!.part)).toBe('exams.attempts_2026_11');
    await db.db.execute(sql`delete from exams.attempts where id = ${novId}`);
  });
});
