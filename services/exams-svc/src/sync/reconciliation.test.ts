// reconciliation.test.ts — zero-diff job (S3a T6 Step 2): ok / drift (count +
// sample) / skipped (bridge chưa cấu hình — local default) / error (không crash
// job). diffAttempts: so field-level theo attemptId, score theo number.
import { describe, expect, it, vi } from 'vitest';
import {
  diffAttempts,
  runReconciliation,
  type NewAttemptSample,
  type ReconciliationDeps,
} from './reconciliation.js';

function makeDeps(overrides: Partial<ReconciliationDeps> = {}) {
  const log = vi.fn();
  const persist = vi.fn(async () => undefined);
  const deps: ReconciliationDeps = {
    newCounts: async () => ({ attempts: 10, results: 10 }),
    legacyCounts: async () => ({ attempts: 10, results: 10 }),
    sampleDiffs: async () => [],
    persist,
    log,
    ...overrides,
  };
  return { deps, log, persist };
}

const ROW_ID = '11111111-1111-4111-8111-111111111111';

describe('runReconciliation', () => {
  it('zero-diff → status ok + persist 1 row', async () => {
    const { deps, log, persist } = makeDeps();
    const row = await runReconciliation(deps, { id: ROW_ID });
    expect(row.status).toBe('ok');
    expect(row.counts.attempts).toEqual({ new: 10, legacy: 10 });
    expect(row.sampledDiffs).toEqual([]);
    expect(persist).toHaveBeenCalledTimes(1);
    expect(log).not.toHaveBeenCalledWith('error', expect.anything(), expect.anything());
  });

  it('bridge chưa cấu hình (legacyCounts null) → status skipped — local default, vẫn persist', async () => {
    const { deps, persist } = makeDeps({ legacyCounts: async () => null });
    const row = await runReconciliation(deps, { id: ROW_ID });
    expect(row.status).toBe('skipped');
    expect(row.details.reason).toBe('legacy_bridge_not_configured');
    expect(persist).toHaveBeenCalledTimes(1);
  });

  it('count lệch → drift + log error (alert seam)', async () => {
    const { deps, log } = makeDeps({
      legacyCounts: async () => ({ attempts: 9, results: 10 }),
    });
    const row = await runReconciliation(deps, { id: ROW_ID });
    expect(row.status).toBe('drift');
    expect(row.details.countDrift).toBe(true);
    expect(log).toHaveBeenCalledWith(
      'error',
      'reconciliation DRIFT — legacy vs new lệch',
      expect.anything(),
    );
  });

  it('sample field-level lệch → drift dù count khớp', async () => {
    const { deps } = makeDeps({
      sampleDiffs: async () => [
        { attemptId: 'a-1', field: 'rawScore', newValue: 8, legacyValue: 7 },
      ],
    });
    const row = await runReconciliation(deps, { id: ROW_ID });
    expect(row.status).toBe('drift');
    expect(row.details.sampleDrift).toBe(true);
    expect(row.sampledDiffs).toHaveLength(1);
  });

  it('deps throw → status error (job không crash) + persist', async () => {
    const { deps, persist } = makeDeps({
      newCounts: async () => {
        throw new Error('db down');
      },
    });
    const row = await runReconciliation(deps, { id: ROW_ID });
    expect(row.status).toBe('error');
    expect(row.details.error).toBe('db down');
    expect(persist).toHaveBeenCalledTimes(1);
  });
});

describe('diffAttempts — sampled field-level', () => {
  const fresh: NewAttemptSample[] = [
    { attemptId: 'a-1', status: 'scored', submittedAt: '2026-11-14T09:00:00.000Z', rawScore: '8' },
    { attemptId: 'a-2', status: 'partial', submittedAt: null, rawScore: null },
  ];

  it('giống nhau (score string vs number) → 0 diff', () => {
    const legacy = [
      { attemptId: 'a-1', status: 'SCORED', submittedAt: '2026-11-14T09:00:00Z', rawScore: 8 },
      { attemptId: 'a-2', status: 'partial', submittedAt: null, rawScore: null },
    ];
    expect(diffAttempts(fresh, legacy)).toEqual([]);
  });

  it('lệch từng field → diff đúng field, join theo attemptId', () => {
    const legacy = [
      { attemptId: 'a-1', status: 'scored', submittedAt: '2026-11-14T09:00:00Z', rawScore: 7 },
      { attemptId: 'a-2', status: 'open', submittedAt: null, rawScore: null },
      { attemptId: 'a-3', status: 'scored', submittedAt: '2026-11-14T10:00:00Z', rawScore: 5 }, // chỉ legacy — counts bắt
    ];
    const diffs = diffAttempts(fresh, legacy);
    expect(diffs).toContainEqual({ attemptId: 'a-1', field: 'rawScore', newValue: '8', legacyValue: 7 });
    expect(diffs).toContainEqual({ attemptId: 'a-2', field: 'status', newValue: 'partial', legacyValue: 'open' });
    expect(diffs.filter((d) => d.attemptId === 'a-3')).toEqual([]); // không so phần không giao
  });

  it('timestamp lệch trên ±1s → diff (clock skew dưới 1s bỏ qua)', () => {
    const legacy = [
      { attemptId: 'a-1', status: 'scored', submittedAt: '2026-11-14T09:00:00.5Z', rawScore: 8 },
    ];
    expect(diffAttempts([fresh[0]!], legacy)).toEqual([]);
    const late = [
      { attemptId: 'a-1', status: 'scored', submittedAt: '2026-11-14T09:05:00Z', rawScore: 8 },
    ];
    expect(diffAttempts([fresh[0]!], late)).toHaveLength(1);
  });
});
