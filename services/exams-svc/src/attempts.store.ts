// attempts.store.ts — interface chung cho attempts store: PgAttemptsRepo (T4 —
// DB-backed durable-accept §3.5) và AttemptsRepo mock (no-DB fallback, compose
// hiện tại). Route layer chỉ biết interface này → chọn repo theo env ở
// server.ts, handler/test không đổi.
import type { AttemptResult, AnswerEntry, ScaledDocument } from './scoring/engine.js';

export type AttemptStatus = 'open' | 'pending' | 'partial' | 'scored';

/** View 1 attempt — đúng shape contract (contracts/openapi/exams.yaml Attempt). */
export interface AttemptView {
  id: string;
  formId: string;
  userId: string;
  status: AttemptStatus;
  /** handle 202 (§3.5) — stable across idempotent replays */
  submissionId: string | null;
  submittedAt: string | null;
  scoredAt: string | null;
  result: (AttemptResult & { scaled?: ScaledDocument }) | null;
}

export interface AttemptsStore {
  /** T4 flow thật: create attempt (status open) cho user trên một form. */
  create(formId: string, userId: string): Promise<AttemptView>;
  /** Durable-accept: validate idempotency key, persist answers + đóng attempt +
   *  outbox `exam.submitted` trong MỘT tx; replay cùng key → cùng handle. */
  submit(id: string, idempotencyKey: string, answers: AnswerEntry[], userId: string): Promise<AttemptView>;
  get(id: string): Promise<AttemptView | undefined>;
}
