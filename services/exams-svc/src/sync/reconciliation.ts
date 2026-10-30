// reconciliation.ts — zero-diff reconciliation job (S3a T6 Step 2): nightly
// row-count + sampled field-level diff giữa DB mới (schema `exams`) và legacy
// (qua bridge) → row vào `exams.reconciliation_results` + log error khi drift.
// Exit gate T7 Step 4 cần **2 tuần liên tiếp zero-diff** — bảng này là bằng
// chứng (docs/runbooks/s3a-cutover.md §Exit gate, verdict CHỜ-BẠN cutover thật).
//
// Status: ok (không lệch) · drift (count/sample lệch — ALERT) · skipped (bridge
// chưa cấu hình — local default, honest) · error (deps throw — job không crash).
// Bridge (ADR-0008 seam): legacy doltech chưa có endpoint — chạy local không
// bridge luôn ra 'skipped'; đo được thật khi bridge đứng lên (runbook).
import type { LogFn } from '../types/log.js';
import type { LegacyAttemptSample } from './legacy-bridge.js';

export const RECONCILIATION_SAMPLE_LIMIT = 50;

export type ReconciliationStatus = 'ok' | 'drift' | 'skipped' | 'error';

export interface NewAttemptSample {
  attemptId: string;
  status: string | null;
  submittedAt: string | null;
  rawScore: number | string | null;
}

export interface SampleDiff {
  attemptId: string;
  field: 'status' | 'submittedAt' | 'rawScore';
  newValue: unknown;
  legacyValue: unknown;
}

export interface ReconciliationResult {
  id: string;
  ranAt: string; // RFC3339
  status: ReconciliationStatus;
  counts: {
    attempts: { new: number; legacy: number } | null;
    results: { new: number; legacy: number } | null;
  };
  sampledDiffs: SampleDiff[];
  details: Record<string, unknown>;
}

export interface ReconciliationDeps {
  newCounts(): Promise<{ attempts: number; results: number }>;
  /** null = legacy không đo được (bridge chưa cấu hình) → status 'skipped'. */
  legacyCounts(): Promise<{ attempts: number; results: number } | null>;
  sampleDiffs(limit: number): Promise<SampleDiff[]>;
  persist(row: ReconciliationResult): Promise<void>;
  log: LogFn;
}

/** So field-level N attempt (join theo attemptId — chỉ so phần giao, row thiếu
 *  1 phía do counts bắt). Score so theo number (pg numeric = string), timestamp
 *  so theo ISO string sau normalize ms. */
export function diffAttempts(newRows: NewAttemptSample[], legacyRows: LegacyAttemptSample[]): SampleDiff[] {
  const legacyById = new Map(legacyRows.map((r) => [r.attemptId, r]));
  const diffs: SampleDiff[] = [];
  for (const fresh of newRows) {
    const legacy = legacyById.get(fresh.attemptId);
    if (!legacy) continue;
    const scoreEq =
      (fresh.rawScore ?? null) === (legacy.rawScore ?? null) ||
      (fresh.rawScore != null && legacy.rawScore != null && Number(fresh.rawScore) === Number(legacy.rawScore));
    const timeEq = eqInstant(fresh.submittedAt, legacy.submittedAt);
    const statusEq = norm(fresh.status) === norm(legacy.status);
    if (!statusEq) diffs.push({ attemptId: fresh.attemptId, field: 'status', newValue: fresh.status, legacyValue: legacy.status });
    if (!timeEq) diffs.push({ attemptId: fresh.attemptId, field: 'submittedAt', newValue: fresh.submittedAt, legacyValue: legacy.submittedAt });
    if (!scoreEq) diffs.push({ attemptId: fresh.attemptId, field: 'rawScore', newValue: fresh.rawScore, legacyValue: legacy.rawScore });
  }
  return diffs;
}

const norm = (s: string | null | undefined): string => (s ?? '').trim().toLowerCase();
const eqInstant = (a: string | null, b: string | null): boolean => {
  if ((a ?? null) === (b ?? null)) return true;
  if (!a || !b) return false;
  const ta = Date.parse(a);
  const tb = Date.parse(b);
  return !Number.isNaN(ta) && !Number.isNaN(tb) && Math.abs(ta - tb) < 1000; // ±1s clock skew
};

/**
 * 1 lượt nightly — KHÔNG BAO GIỜ throw (job cron không crash): mọi lỗi xử lý
 * thành row status 'error'. Persist fail thì propagate (caller — CLI — exit 2).
 */
export async function runReconciliation(
  deps: ReconciliationDeps,
  opts: { id: string; now?: Date } = { id: crypto.randomUUID() },
): Promise<ReconciliationResult> {
  const ranAt = (opts.now ?? new Date()).toISOString();
  let status: ReconciliationStatus = 'ok';
  let counts: ReconciliationResult['counts'] = { attempts: null, results: null };
  let sampledDiffs: SampleDiff[] = [];
  const details: Record<string, unknown> = {};

  try {
    const legacy = await deps.legacyCounts();
    if (!legacy) {
      status = 'skipped';
      details.reason = 'legacy_bridge_not_configured';
    } else {
      const fresh = await deps.newCounts();
      counts = {
        attempts: { new: fresh.attempts, legacy: legacy.attempts },
        results: { new: fresh.results, legacy: legacy.results },
      };
      sampledDiffs = await deps.sampleDiffs(RECONCILIATION_SAMPLE_LIMIT);
      const countDrift =
        fresh.attempts !== legacy.attempts || fresh.results !== legacy.results;
      if (countDrift || sampledDiffs.length > 0) {
        status = 'drift';
        details.countDrift = countDrift;
        details.sampleDrift = sampledDiffs.length > 0;
      }
    }
  } catch (err) {
    status = 'error';
    details.error = err instanceof Error ? err.message : String(err);
  }

  const row: ReconciliationResult = { id: opts.id, ranAt, status, counts, sampledDiffs, details };

  if (status === 'drift') {
    // Alert seam (T6 Step 2 "alert on drift") — Sentry wiring khi staging;
    // local: log error JSON (conventions/03) là tín hiệu alert.
    deps.log('error', 'reconciliation DRIFT — legacy vs new lệch', {
      reconciliationId: row.id,
      counts: row.counts,
      sampleDiffs: sampledDiffs.length,
    });
  }

  await deps.persist(row);
  return row;
}
