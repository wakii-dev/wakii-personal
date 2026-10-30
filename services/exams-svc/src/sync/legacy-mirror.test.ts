// legacy-mirror.test.ts — dual-write mirror consumer (S3a T6 Step 2): flag-off
// no-op, filter-by-type, mirror + record + commit, retry ×3 → DLQ. Golden
// fixture exam.submitted.json load chung (pattern scoring/worker.test.ts).
import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { handleMirrorMessage, type MirrorDeps } from './legacy-mirror.js';

const here = new URL('.', import.meta.url).pathname;
const FIXTURE = JSON.parse(
  readFileSync(here + '../../../../contracts/events/fixtures/exam.submitted.json', 'utf8'),
) as { type: string; payload: { attemptId: string; submissionId: string } };

function makeDeps(overrides: Partial<MirrorDeps> = {}) {
  const mirrorSubmission = vi.fn(async () => undefined);
  const recordMirrored = vi.fn(async () => undefined);
  const dlqSend = vi.fn(async () => undefined);
  const commit = vi.fn(async () => undefined);
  const log = vi.fn();
  const deps = {
    dualWriteOn: () => true,
    bridge: { mirrorSubmission },
    recordMirrored,
    dlq: { send: dlqSend },
    commit,
    log,
    delay: async () => undefined,
    ...overrides,
  } as MirrorDeps & {
    bridge: { mirrorSubmission: typeof mirrorSubmission };
    recordMirrored: typeof recordMirrored;
    commit: typeof commit;
  };
  return { deps, mirrorSubmission, recordMirrored, dlqSend, commit };
}

describe('handleMirrorMessage — flag-gated no-op (rollback T7 Step 2)', () => {
  it('dualWrite OFF (default) → KHÔNG mirror, KHÔNG DLQ, vẫn commit (không kẹt offset)', async () => {
    const { deps, mirrorSubmission, dlqSend, commit } = makeDeps({ dualWriteOn: () => false });
    await handleMirrorMessage(JSON.stringify(FIXTURE), deps);
    expect(mirrorSubmission).not.toHaveBeenCalled();
    expect(dlqSend).not.toHaveBeenCalled();
    expect(commit).toHaveBeenCalledTimes(1);
  });
});

describe('handleMirrorMessage — filter-by-type + payload guard', () => {
  it('exam.submitted (golden fixture) → mirrorSubmission(payload) + recordMirrored + commit', async () => {
    const { deps, mirrorSubmission, recordMirrored, commit, dlqSend } = makeDeps();
    await handleMirrorMessage(JSON.stringify(FIXTURE), deps);
    expect(mirrorSubmission).toHaveBeenCalledWith(
      expect.objectContaining({
        attemptId: FIXTURE.payload.attemptId,
        submissionId: FIXTURE.payload.submissionId,
        vertical: 'toeic',
      }),
    );
    expect(recordMirrored).toHaveBeenCalledWith(FIXTURE.payload.attemptId, FIXTURE.payload.submissionId);
    expect(commit).toHaveBeenCalledTimes(1);
    expect(dlqSend).not.toHaveBeenCalled();
  });

  it('type khác (exam.scored) → commit + bỏ qua (không mirror loop)', async () => {
    const { deps, mirrorSubmission, commit } = makeDeps();
    await handleMirrorMessage(JSON.stringify({ ...FIXTURE, type: 'exam.scored' }), deps);
    expect(mirrorSubmission).not.toHaveBeenCalled();
    expect(commit).toHaveBeenCalledTimes(1);
  });

  it('JSON hỏng → DLQ invalid_json + commit', async () => {
    const { deps, dlqSend, commit } = makeDeps();
    await handleMirrorMessage('{broken', deps);
    expect(String(dlqSend.mock.calls[0]![0])).toContain('invalid_json');
    expect(commit).toHaveBeenCalledTimes(1);
  });

  it('payload thiếu submissionId → DLQ invalid_payload + commit', async () => {
    const { deps, dlqSend, commit, mirrorSubmission } = makeDeps();
    const envelope = { ...FIXTURE, payload: { attemptId: FIXTURE.payload.attemptId } };
    await handleMirrorMessage(JSON.stringify(envelope), deps);
    expect(mirrorSubmission).not.toHaveBeenCalled();
    expect(String(dlqSend.mock.calls[0]![0])).toContain('invalid_payload');
    expect(commit).toHaveBeenCalledTimes(1);
  });
});

describe('handleMirrorMessage — retry ×3 in-memory rồi DLQ (rule 7)', () => {
  it('fail 2 lần rồi OK → retry với backoff, KHÔNG DLQ, commit 1 lần', async () => {
    let calls = 0;
    const mirrorSubmission = vi.fn(async () => {
      calls++;
      if (calls < 3) throw new Error('bridge 503');
    });
    const delay = vi.fn(async () => undefined);
    const { deps, commit, dlqSend, recordMirrored } = makeDeps({ bridge: { mirrorSubmission }, delay });
    await handleMirrorMessage(JSON.stringify(FIXTURE), deps);
    expect(calls).toBe(3);
    expect(delay).toHaveBeenCalledTimes(2);
    expect(recordMirrored).toHaveBeenCalledTimes(1);
    expect(commit).toHaveBeenCalledTimes(1);
    expect(dlqSend).not.toHaveBeenCalled();
  });

  it('fail cả 3 lượt → DLQ mirror_failed_after_retries + commit (không block partition)', async () => {
    const mirrorSubmission = vi.fn(async () => {
      throw new Error('bridge down');
    });
    const { deps, commit, dlqSend, recordMirrored } = makeDeps({ bridge: { mirrorSubmission } });
    await handleMirrorMessage(JSON.stringify(FIXTURE), deps);
    expect(mirrorSubmission).toHaveBeenCalledTimes(3);
    expect(recordMirrored).not.toHaveBeenCalled();
    expect(String(dlqSend.mock.calls[0]![0])).toContain('mirror_failed_after_retries');
    expect(String(dlqSend.mock.calls[0]![0])).toContain(FIXTURE.payload.attemptId);
    expect(commit).toHaveBeenCalledTimes(1);
  });
});
