// repo.pg.ts — DB-backed attempts store (S3a-T4): durable-accept §3.5 ĐÚNG
// nghĩa — validate idempotency key (replay cùng key → CÙNG handle), persist
// final answers + đóng attempt + INSERT outbox `exam.submitted` trong MỘT tx,
// trả handle (KHÔNG score). Score do scoring worker ghi qua scoreSubmission()
// (consume `exam.submitted` → engine + transform → results + status +
// outbox `exam.scored`, cũng 1 tx — conventions/09 rule 2, ADR-0008).
// Schema: contracts/db/exams-schema.sql (partitioned per §12.3 L0).
import { and, eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import type { ApplyResult, AutosaveEventInput } from '../autosave/consumer.js';
import type { MockForm } from '../forms.data.js';
import { findForm, formQuestions } from '../forms.data.js';
import type { AttemptsStore, AttemptView } from '../attempts.store.js';
import { AttemptAlreadySubmittedError, AttemptNotFoundError, FormNotFoundError, mockAttemptId } from '../attempts.repo.js';
import type { AnswerEntry } from '../scoring/engine.js';
import { applyTransform, scoreExactPhase } from '../scoring/engine.js';
import { answers, attempts, idempotencyKeys, outbox, results, type AttemptRow } from './schema.js';

function toView(row: AttemptRow, result: AttemptView['result'], scoredAt: Date | null): AttemptView {
  return {
    id: row.id,
    formId: row.testId,
    userId: row.userId,
    status: row.status as AttemptView['status'],
    submissionId: row.submissionId,
    submittedAt: row.submittedAt ? row.submittedAt.toISOString() : null,
    scoredAt: scoredAt ? scoredAt.toISOString() : null,
    result,
  };
}

export class PgAttemptsRepo implements AttemptsStore {
  constructor(private readonly db: NodePgDatabase) {}

  /**
   * Boot seed — mock affordance giữ nguyên ở DB mode: mỗi active form 1 attempt
   * mở sẵn, deterministic theo (formId, tháng) để curl/e2e có id chạy ngay.
   * started_at = 00:00 ngày 1 của tháng hiện tại (UTC) → rơi đúng partition
   * tháng đó; restart trong tháng = cùng (id, started_at) → ON CONFLICT DO
   * NOTHING (PK composite — PG partition rule) = idempotent boot. Partition
   * 001_exams.sql có sẵn 2026_10 + 2026_11; tháng kế do rolling job tạo trước.
   */
  async seedActiveForms(forms: MockForm[], userId = 'demo-user', now: Date = new Date()): Promise<void> {
    if (forms.length === 0) return;
    const startedAt = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    await this.db
      .insert(attempts)
      .values(
        forms.map((f) => ({
          id: mockAttemptId(f.id, startedAt),
          userId,
          testId: f.id,
          vertical: f.vertical,
          status: 'open' as const,
          idempotencyKey: crypto.randomUUID(),
          startedAt,
        })),
      )
      .onConflictDoNothing({ target: [attempts.id, attempts.startedAt] }); // PK composite
  }

  /**
   * T4 flow thật: create attempt (status open) cho user JWT trên một form.
   * idempotency_key NOT NULL (schema) → placeholder UUID lúc tạo; submit GHI ĐÈ
   * bằng key của client trong cùng tx (canonical DDL note #1b).
   */
  async create(formId: string, userId: string): Promise<AttemptView> {
    const form = findForm(formId);
    if (!form) throw new FormNotFoundError(formId);
    const rows: AttemptRow[] = await this.db
      .insert(attempts)
      .values({
        id: crypto.randomUUID(),
        userId,
        testId: form.id,
        vertical: form.vertical,
        status: 'open',
        idempotencyKey: crypto.randomUUID(),
        startedAt: new Date(),
      })
      .returning();
    return toView(rows[0]!, null, null);
  }

  /**
   * Durable-accept (§3.5) — MỘT tx:
   *   1. CLAIM key trong exams.idempotency_keys (global uniqueness DB-enforced):
   *      conflict + owner KHÁC attempt → 409; owner CÙNG attempt → replay
   *      (CÙNG handle, không emit event thứ hai).
   *   2. UPDATE attempts SET status='pending', submission_id, idempotency_key
   *      WHERE id AND status='open' (0 rows → attempt đã đóng với key khác → 409).
   *   3. INSERT answers (batch).
   *   4. INSERT outbox(exam.submitted).
   * Throw bất kỳ bước nào → ROLLBACK: claim/answers/outbox CÙNG biến mất.
   */
  async submit(id: string, idempotencyKey: string, answersInput: AnswerEntry[], userId: string): Promise<AttemptView> {
    return this.db.transaction(async (tx) => {
      const submissionId = crypto.randomUUID();
      const now = new Date();

      // Bước 1 — claim key (registry không partition — canonical DDL note #1a)
      const claimed = await tx
        .insert(idempotencyKeys)
        .values({ key: idempotencyKey, attemptId: id, submissionId })
        .onConflictDoNothing({ target: idempotencyKeys.key })
        .returning();
      if (claimed.length === 0) {
        // key đã tồn tại: submission khác (→ 409) hoặc replay cùng attempt
        const owners = await tx.select().from(idempotencyKeys).where(eq(idempotencyKeys.key, idempotencyKey));
        if (owners[0]?.attemptId !== id) {
          // client tái dụng key chéo attempt — không đè submission thật
          throw new AttemptAlreadySubmittedError();
        }
        const existing = await tx.select().from(attempts).where(eq(attempts.id, id));
        if (existing.length === 0) throw new AttemptNotFoundError(id);
        return toView(existing[0]!, null, null); // idempotent replay — CÙNG handle
      }

      // Bước 2 — đóng attempt
      const updated: AttemptRow[] = await tx
        .update(attempts)
        .set({ status: 'pending', submittedAt: now, submissionId, idempotencyKey, userId })
        .where(and(eq(attempts.id, id), eq(attempts.status, 'open')))
        .returning();
      if (updated.length === 0) {
        const existing = await tx.select().from(attempts).where(eq(attempts.id, id));
        if (existing.length === 0) throw new AttemptNotFoundError(id);
        // attempt đã đóng với key KHÁC (key này chưa từng claim được trước đó)
        throw new AttemptAlreadySubmittedError();
      }
      const row = updated[0];

      const form = findForm(row.testId);
      const semanticByUuid = new Map(form ? formQuestions(form).map((q) => [q.uuid, q.semantic]) : []);
      if (answersInput.length > 0) {
        await tx.insert(answers).values(
          answersInput.map((a) => ({
            attemptId: id,
            questionUuid: a.questionUuid,
            semantic: semanticByUuid.get(a.questionUuid) ?? 'unknown',
            payload: a.value ?? null,
          })),
        );
      }

      await tx.insert(outbox).values({
        id: crypto.randomUUID(),
        type: 'exam.submitted',
        payload: {
          attemptId: id,
          submissionId,
          formId: row.testId,
          vertical: row.vertical,
          userId,
          answerCount: answersInput.length,
          submittedAt: now.toISOString(),
        },
      });

      return toView(row, null, null);
    });
  }

  /** Attempt view cho GET status — result đọc từ `exams.results` (worker ghi).
   *  scoredAt chỉ set khi status scored (parity mock: partial = AI còn pending). */
  async get(id: string): Promise<AttemptView | undefined> {
    const rows = await this.db.select().from(attempts).where(eq(attempts.id, id));
    if (rows.length === 0) return undefined;
    const row = rows[0];
    let result: AttemptView['result'] = null;
    let scoredAt: Date | null = null;
    if (row.status === 'partial' || row.status === 'scored') {
      const resRows = await this.db.select().from(results).where(eq(results.attemptId, id));
      const res = resRows[0];
      const doc = (res?.scaled ?? null) as (AttemptView['result'] & object) | null;
      if (res && doc) {
        result = {
          rawScore: Number(res.rawScore),
          maxScore: doc.maxScore,
          aiPending: doc.aiPending,
          perQuestion: doc.perQuestion,
          scaled: doc.scaled,
        };
      }
      if (row.status === 'scored') scoredAt = res?.scoredAt ?? null;
    }
    return toView(row, result, scoredAt);
  }

  /**
   * Scoring worker entry (consume `exam.submitted`): load attempt + answers →
   * engine exact + transform vertical → MỘT tx: INSERT results
   * (ON CONFLICT DO NOTHING = idempotent theo replay) + UPDATE status +
   * INSERT outbox `exam.scored`. Replay (results đã có) → KHÔNG emit event
   * thứ hai (exam-events.md consumer rule), trả { replay: true }.
   * `loadForm` inject (FormCache) — form mất = throw → worker retry → DLQ.
   */
  async scoreSubmission(
    attemptId: string,
    loadForm: (formId: string) => Promise<MockForm | null>,
  ): Promise<{ replay: boolean; status: 'partial' | 'scored'; rawScore: number }> {
    const rows = await this.db.select().from(attempts).where(eq(attempts.id, attemptId));
    if (rows.length === 0) throw new AttemptNotFoundError(attemptId);
    const att = rows[0];

    const form = await loadForm(att.testId);
    if (!form) throw new Error('form không tồn tại: ' + att.testId);

    const answerRows = await this.db.select().from(answers).where(eq(answers.attemptId, attemptId));
    // Draft (autosave consumer) + final (submit) có thể cùng tồn tại cho 1 câu —
    // scoring lấy MỖI câu đúng 1 lần: recorded_at mới nhất thắng (S3a-T5).
    const latestByQuestion = new Map<string, (typeof answerRows)[number]>();
    for (const r of [...answerRows].sort((a, b) => a.recordedAt.getTime() - b.recordedAt.getTime())) {
      latestByQuestion.set(r.questionUuid, r);
    }
    const answerInput: AnswerEntry[] = [...latestByQuestion.values()].map((r) => ({
      questionUuid: r.questionUuid,
      value: r.payload,
    }));

    const result = scoreExactPhase(form, answerInput);
    const scaled = applyTransform(form, result);
    const status = result.aiPending ? ('partial' as const) : ('scored' as const);
    const scoredAt = new Date();
    // results.scaled = TOÀN BỘ settled document (perQuestion/maxScore/aiPending
    // + scaled transform) — GET build AttemptResult từ raw_score + document này.
    const document = { ...result, scaled };

    const inserted = await this.db.transaction(async (tx) => {
      const ins = await tx
        .insert(results)
        .values({ attemptId, rawScore: String(result.rawScore), scaled: document, scoredAt })
        .onConflictDoNothing({ target: results.attemptId })
        .returning();
      if (ins.length === 0) return false; // replay — không làm gì, không emit
      await tx
        .update(attempts)
        .set({ status, ...(status === 'scored' ? { scoredAt } : {}) })
        .where(and(eq(attempts.id, attemptId), eq(attempts.status, 'pending')));
      await tx.insert(outbox).values({
        id: crypto.randomUUID(),
        type: 'exam.scored',
        payload: {
          attemptId,
          submissionId: att.submissionId,
          status,
          rawScore: result.rawScore,
          aiPending: result.aiPending,
          scaled,
          scoredAt: scoredAt.toISOString(),
        },
      });
      return true;
    });

    return { replay: !inserted, status, rawScore: result.rawScore };
  }

  /**
   * Autosave consumer entry (consume `session.autosaved` — S3a-T5, topic
   * `session-events`): 1 tx — guard attempt còn `open` + resolve semantic từ
   * form (KHÔNG tin client — như submit) + upsert per question. Upsert =
   * DELETE dòng cũ của (attempt, question) rồi INSERT 1 dòng mới — latest-wins
   * idempotent theo end-state (replay an toàn). Bảng `answers` partitioned
   * KHÔNG có unique (attempt, question) vì PG đòi partition key trong unique —
   * serialization đảm bảo bởi Kafka key (= attemptId, 1 partition per attempt)
   * + group đơn (contracts/events/session-events.md). payload rỗng → {} (cột
   * jsonb NOT NULL).
   * Trả `skipped_*` = hành vi đúng, KHÔNG lỗi (consumer commit không retry).
   */
  async applyAutosaveBatch(attemptId: string, events: AutosaveEventInput[]): Promise<ApplyResult> {
    return this.db.transaction(async (tx) => {
      const rows = await tx.select().from(attempts).where(eq(attempts.id, attemptId));
      if (rows.length === 0) return 'skipped_missing';
      const att = rows[0];
      if (att.status !== 'open') return 'skipped_closed'; // draft sau submit không đè final answers
      const form = findForm(att.testId);
      const semanticByUuid = new Map(form ? formQuestions(form).map((q) => [q.uuid, q.semantic]) : []);
      for (const e of events) {
        await tx
          .delete(answers)
          .where(and(eq(answers.attemptId, attemptId), eq(answers.questionUuid, e.questionUuid)));
        await tx.insert(answers).values({
          attemptId,
          questionUuid: e.questionUuid,
          semantic: semanticByUuid.get(e.questionUuid) ?? 'unknown',
          payload: (e.payload ?? {}) as object,
        });
      }
      return 'applied';
    });
  }
}
