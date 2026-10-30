// attempts.repo.ts — in-memory attempts store + submit state machine (T3 mock).
//
// Contract (contracts/openapi/exams.yaml §3.5 durable-accept):
//   submit  → 202 + handle (submissionId), KHÔNG BAO GIỜ trả score trong 202;
//   same idempotencyKey replay → 202 với CÙNG submissionId (idempotent);
//   different key sau khi attempt đã đóng → 409 CONFLICT;
//   status  → open | pending | partial | scored.
//
// Async scoring là MOCK 2 phase (timer, không Kafka — Kafka seam lands ở S3a):
//   t0+scoringDelayMs → exact-scorable questions có điểm (partial khi còn AI);
//   t0+scoringDelayMs+aiDelayMs → record-audio có điểm AI giả (scored).
import type { MockForm } from './forms.data.js';
import { findForm, formQuestions } from './forms.data.js';
import type { AnswerEntry, AttemptResult } from './scoring.js';
import { scoreExactPhase } from './scoring.js';

export type AttemptStatus = 'open' | 'pending' | 'partial' | 'scored';

export interface AttemptRecord {
  id: string;
  formId: string;
  userId: string;
  status: AttemptStatus;
  submissionId: string | null;
  idempotencyKey: string | null;
  answers: AnswerEntry[];
  submittedAt: string | null;
  scoredAt: string | null;
  result: AttemptResult | null;
}

export class AttemptAlreadySubmittedError extends Error {
  constructor() {
    super('attempt already submitted with a different idempotency key');
  }
}

export interface AttemptsRepoDeps {
  /** Mock phase-1 delay (exact scoring) — ms. */
  scoringDelayMs: number;
  /** Mock phase-2 delay (AI grading) — ms, cộng thêm sau phase 1. */
  aiDelayMs: number;
  /** Test seam: thay setTimeout (mặc định global). */
  schedule?: (fn: () => void, ms: number) => unknown;
}

export class AttemptsRepo {
  private readonly attempts = new Map<string, AttemptRecord>();
  private readonly schedule: (fn: () => void, ms: number) => unknown;

  constructor(private readonly deps: AttemptsRepoDeps) {
    this.schedule = deps.schedule ?? ((fn, ms) => setTimeout(fn, ms));
  }

  /** Boot seed — mỗi form 1 attempt mở sẵn để curl/e2e có id chạy ngay (mock affordance). */
  seedForForms(forms: MockForm[], userId = 'demo-user'): void {
    for (const form of forms) {
      const id = mockAttemptId(form.id);
      if (!this.attempts.has(id)) {
        this.attempts.set(id, {
          id,
          formId: form.id,
          userId,
          status: 'open',
          submissionId: null,
          idempotencyKey: null,
          answers: [],
          submittedAt: null,
          scoredAt: null,
          result: null,
        });
      }
    }
  }

  get(id: string): AttemptRecord | undefined {
    return this.attempts.get(id);
  }

  /** Số attempt đã seed — readyz dùng làm REAL check (conventions/02 rule 2). */
  size(): number {
    return this.attempts.size;
  }

  /**
   * Durable-accept (mock): attempt phải đang open. Trả record ở trạng thái pending
   * (status máy đã nhận, chờ scoring) — score đọc qua GET /attempts/:id.
   */
  submit(id: string, idempotencyKey: string, answers: AnswerEntry[], userId: string): AttemptRecord {
    const attempt = this.attempts.get(id);
    if (!attempt) {
      // Mock affordance: attempt mới theo client cung cấp vẫn phải thuộc 1 form biết trước.
      throw new AttemptNotFoundError(id);
    }
    if (attempt.status !== 'open') {
      if (attempt.idempotencyKey === idempotencyKey) {
        return attempt; // idempotent replay — cùng handle
      }
      throw new AttemptAlreadySubmittedError();
    }
    const form = findForm(attempt.formId);
    if (!form) throw new AttemptNotFoundError(id);

    attempt.status = 'pending';
    attempt.submissionId = crypto.randomUUID();
    attempt.idempotencyKey = idempotencyKey;
    attempt.answers = [...answers];
    attempt.submittedAt = new Date().toISOString();
    attempt.userId = userId || attempt.userId;

    this.scheduleMockScoring(attempt, form);
    return attempt;
  }

  private scheduleMockScoring(attempt: AttemptRecord, form: MockForm): void {
    this.schedule(() => {
      // phase 1 — exact scoring (authoritative, in-process như flow thật)
      attempt.result = scoreExactPhase(form, attempt.answers);
      attempt.status = attempt.result.aiPending ? 'partial' : 'scored';
      if (!attempt.result.aiPending) attempt.scoredAt = new Date().toISOString();

      this.schedule(() => {
        // phase 2 — AI mock: record-audio nhận điểm giả (subscores đủ dùng cho demo)
        const aiUuids = new Set(
          formQuestions(form)
            .filter((q) => q.scorerKind === 'ai-grading')
            .map((q) => q.uuid),
        );
        if (attempt.result) {
          for (const r of attempt.result.perQuestion) {
            if (r.score === null && aiUuids.has(r.questionUuid)) {
              r.score = 1;
              r.correct = true;
            }
          }
          attempt.result.rawScore = attempt.result.perQuestion.reduce((s, r) => s + (r.score ?? 0), 0);
          attempt.result.aiPending = false;
        }
        attempt.status = 'scored';
        attempt.scoredAt = new Date().toISOString();
      }, this.deps.aiDelayMs);
    }, this.deps.scoringDelayMs);
  }
}

export class AttemptNotFoundError extends Error {
  constructor(id: string) {
    super('attempt ' + id + ' không tồn tại');
  }
}

/** Deterministic mock attempt id cho form (curl/e2e discoverable, test-stable). */
export function mockAttemptId(formId: string): string {
  // UUID v4-shaped, determinstic từ formId — không cần thêm API create-attempt ở T3.
  return 'a0000000-0000-4000-8000-' + formId.replace(/[^0-9a-f]/gi, '').padEnd(12, '0').slice(0, 12);
}
