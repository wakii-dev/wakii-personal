// legacy-bridge.ts — client sang legacy doltech CHO DUAL-WRITE + RECONCILIATION
// (S3a T6 Step 1/2 — master plan §16).
//
// SEAM (ADR-0008 flagged — captain brief 2026-10-31): legacy doltech CHƯA có
// các endpoint này; đây là contract seam cho một legacy-bridge svc (pattern
// auth-bridge S2 T3 — §15). Bridge chịu trách nhiệm:
//   - mirror-submissions: ghi attempt vào hệ legacy (idempotent theo
//     `attemptId` — at-least-once từ Kafka ⇒ duplicate POST là hành vi chuẩn,
//     bridge upsert);
//   - reads: trả attempt/the-count ĐÚNG SHAPE contract (exams.yaml Attempt) —
//     mapping legacy→contract là VIỆC CỦA BRIDGE, exams-svc không biết legacy shape.
// Local rehearse: chạy exams-diff.ts không bridge → status 'skipped' (honest),
// mirror flag off — xem docs/runbooks/s3a-cutover.md §Local rehearse.
import type { AttemptView } from '../attempts.store.js';

export interface MirrorSubmissionPayload {
  attemptId: string;
  /** handle 202 (§3.5) — bridge dùng làm dedupe phụ. */
  submissionId: string;
  formId: string;
  vertical: string;
  userId?: string;
  answerCount?: number;
  /** RFC3339 — bridge ghi nguyên vụ, không tự sinh (zero-diff reconciliation). */
  submittedAt?: string;
}

export interface LegacyCounts {
  attempts: number;
  results: number;
}

/** Sample field-level cho reconciliation — CHỈ field đo được 2 phía. */
export interface LegacyAttemptSample {
  attemptId: string;
  status: string | null;
  submittedAt: string | null;
  rawScore: number | string | null;
}

export class BridgeNotConfiguredError extends Error {
  constructor() {
    super('legacy bridge chưa cấu hình (EXAMS_LEGACY_BRIDGE_URL) — xem docs/runbooks/s3a-cutover.md');
    this.name = 'BridgeNotConfiguredError';
  }
}

export interface LegacyBridgeClient {
  /** Dual-write mirror (T6 Step 2) — idempotent theo attemptId phía bridge. */
  mirrorSubmission(payload: MirrorSubmissionPayload): Promise<void>;
  /** Row-count cho reconciliation nightly (T6 Step 2). */
  counts(): Promise<LegacyCounts>;
  /** N attempt mới nhất phía legacy — sample field-level diff. */
  sampleAttempts(limit: number): Promise<LegacyAttemptSample[]>;
  /** Read path 'legacy' (T6 Step 2 "reads still legacy") — trả view ĐÚNG
   *  contract; null = legacy không có attempt này. */
  getAttempt(attemptId: string): Promise<AttemptView | null>;
}

export class HttpLegacyBridge implements LegacyBridgeClient {
  private readonly headers: Record<string, string>;

  constructor(
    private readonly baseUrl: string,
    token?: string,
  ) {
    this.headers = { 'content-type': 'application/json' };
    if (token) this.headers.authorization = `Bearer ${token}`;
  }

  private url(path: string): string {
    return `${this.baseUrl.replace(/\/$/, '')}${path}`;
  }

  private async expectOk(res: Response, what: string): Promise<Response> {
    if (!res.ok) {
      throw new Error(`legacy bridge ${what} → HTTP ${res.status}`);
    }
    return res;
  }

  async mirrorSubmission(payload: MirrorSubmissionPayload): Promise<void> {
    const res = await fetch(this.url('/v1/legacy/exams/mirror-submissions'), {
      method: 'POST',
      headers: this.headers,
      body: JSON.stringify(payload),
    });
    await this.expectOk(res, 'mirror-submissions');
  }

  async counts(): Promise<LegacyCounts> {
    const res = await this.expectOk(await fetch(this.url('/v1/legacy/exams/counts'), { headers: this.headers }), 'counts');
    const body = (await res.json()) as { attempts?: unknown; results?: unknown };
    if (typeof body.attempts !== 'number' || typeof body.results !== 'number') {
      throw new Error('legacy bridge counts: shape lệch hợp đồng (cần {attempts: number, results: number})');
    }
    return { attempts: body.attempts, results: body.results };
  }

  async sampleAttempts(limit: number): Promise<LegacyAttemptSample[]> {
    const res = await this.expectOk(
      await fetch(this.url(`/v1/legacy/exams/attempts?limit=${limit}`), { headers: this.headers }),
      'sample-attempts',
    );
    const body = (await res.json()) as unknown;
    if (!Array.isArray(body)) throw new Error('legacy bridge sample-attempts: cần array');
    return body as LegacyAttemptSample[];
  }

  async getAttempt(attemptId: string): Promise<AttemptView | null> {
    const res = await fetch(this.url(`/v1/legacy/exams/attempts/${attemptId}`), { headers: this.headers });
    if (res.status === 404) return null;
    await this.expectOk(res, 'get-attempt');
    return (await res.json()) as AttemptView;
  }
}
