// attempts.repo.ts — in-memory attempts store + submit state machine (T3 mock,
// giữ làm fallback khi KHÔNG có DATABASE_URL — compose hiện tại; DB-backed thật
// là db/repo.pg.ts, cả hai implement AttemptsStore).
//
// Contract (contracts/openapi/exams.yaml §3.5 durable-accept):
//   submit  → 202 + handle (submissionId), KHÔNG BAO GIỜ trả score trong 202;
//   same idempotencyKey replay → 202 với CÙNG submissionId (idempotent);
//   different key sau khi attempt đã đóng → 409 CONFLICT;
//   status  → open | pending | partial | scored.
//
// Async scoring là MOCK 2 phase (timer, không Kafka): t0+scoringDelayMs →
// exact-scorable questions có điểm (partial khi còn AI); t0+scoringDelayMs+
// aiDelayMs → record-audio có điểm AI giả (scored). Engine thật (scoring/engine
// + Kafka exam.submitted/exam.scored) nằm ở repo.pg.ts + scoring/worker.ts.
import type { MockForm } from './forms.data.js';
import { findForm, formQuestions } from './forms.data.js';
import type { AttemptResult, AnswerEntry } from './scoring/engine.js';
import { scoreExactPhase } from './scoring/engine.js';
import type { AttemptsStore, AttemptStatus, AttemptView } from './attempts.store.js';

export type { AttemptStatus };

export class AttemptAlreadySubmittedError extends Error {
  constructor() {
    super('attempt already submitted with a different idempotency key');
  }
}

export class AttemptNotFoundError extends Error {
  constructor(id: string) {
    super('attempt ' + id + ' không tồn tại');
  }
}

export class FormNotFoundError extends Error {
  constructor(formId: string) {
    super('form ' + formId + ' không tồn tại');
  }
}

export interface AttemptRecord extends AttemptView {
  idempotencyKey: string | null;
  answers: AnswerEntry[];
}

export interface AttemptsRepoDeps {
  /** Mock phase-1 delay (exact scoring) — ms. */
  scoringDelayMs: number;
  /** Mock AI grading: ms THÊM sau scoring để record-audio chấm xong (partial → scored). */
  aiDelayMs: number;
  /** Test seam: thay setTimeout (mặc định global). */
  schedule?: (fn: () => void, ms: number) => unknown;
}

export class AttemptsRepo implements AttemptsStore {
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

  async get(id: string): Promise<AttemptRecord | undefined> {
    return this.attempts.get(id);
  }

  /** T4 flow thật (mock mode): create attempt mới (status open). */
  async create(formId: string, userId: string): Promise<AttemptRecord> {
    const form = findForm(formId);
    if (!form) throw new FormNotFoundError(formId);
    const record: AttemptRecord = {
      id: crypto.randomUUID(),
      formId: form.id,
      userId,
      status: 'open',
      submissionId: null,
      idempotencyKey: null,
      answers: [],
      submittedAt: null,
      scoredAt: null,
      result: null,
    };
    this.attempts.set(record.id, record);
    return record;
  }

  /** Số attempt đã seed — readyz dùng làm REAL check (conventions/02 rule 2). */
  size(): number {
    return this.attempts.size;
  }

  /**
   * Durable-accept (mock): attempt phải đang open. Trả record ở trạng thái pending
   * (status máy đã nhận, chờ scoring) — score đọc qua GET /attempts/:id.
   */
  async submit(id: string, idempotencyKey: string, answers: AnswerEntry[], userId: string): Promise<AttemptRecord> {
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

/**
 * Deterministic mock attempt id cho form (curl/e2e discoverable, test-stable).
 * Có năm/tháng (UTC) trong input — DB mode seed theo (formId, tháng) nên mỗi
 * tháng có attempt riêng: không đụng PK composite (id, started_at) của bảng
 * partitioned (attempt cũ ở partition tháng trước không sinh duplicate id
 * cross-partition). Không cần thêm API create-attempt ở T3/T4.
 */
export function mockAttemptId(formId: string, at: Date = new Date()): string {
  const ym = at.getUTCFullYear() + String(at.getUTCMonth() + 1).padStart(2, '0');
  const input = formId + '-' + ym;
  return 'a0000000-0000-4000-8000-' + input.replace(/[^0-9a-f]/gi, '').padEnd(12, '0').slice(0, 12);
}
