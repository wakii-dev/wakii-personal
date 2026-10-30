// worker.test.ts — scoring worker: filter-by-type (chỉ exam.submitted), manual
// commit sau DB op, retry ×3 → DLQ (conventions/09 rule 5/6/7). Golden fixture
// contracts/events/fixtures/exam.submitted.json load chung (2 đầu cùng nguồn).
import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { handleMessage, type ScoringDeps } from './worker.js';

const here = new URL('.', import.meta.url).pathname;
const FIXTURE = JSON.parse(
  readFileSync(here + '../../../../contracts/events/fixtures/exam.submitted.json', 'utf8'),
) as { type: string; payload: { attemptId: string; submissionId: string } };

function makeDeps(overrides: Partial<ScoringDeps> = {}) {
  const score = vi.fn(async () => undefined);
  const dlqSend = vi.fn(async () => undefined);
  const commit = vi.fn(async () => undefined);
  const log = vi.fn();
  const deps = {
    score,
    dlq: { send: dlqSend },
    commit,
    log,
    ...overrides,
  } as ScoringDeps & {
    score: typeof score;
    commit: typeof commit;
    log: typeof log;
  };
  return { deps, score, dlqSend, commit };
}

describe('handleMessage — filter-by-type + manual commit', () => {
  it('exam.submitted (golden fixture) → score(attemptId, submissionId) rồi commit', async () => {
    const { deps, dlqSend } = makeDeps();
    await handleMessage(JSON.stringify(FIXTURE), deps);
    expect(deps.score).toHaveBeenCalledWith(FIXTURE.payload.attemptId, FIXTURE.payload.submissionId);
    expect(deps.commit).toHaveBeenCalledTimes(1);
    expect(dlqSend).not.toHaveBeenCalled();
  });

  it('type khác (exam.scored do chính worker emit) → commit + KHÔNG score (không loop)', async () => {
    const { deps, dlqSend } = makeDeps();
    const envelope = { ...FIXTURE, type: 'exam.scored' };
    await handleMessage(JSON.stringify(envelope), deps);
    expect(deps.score).not.toHaveBeenCalled();
    expect(deps.commit).toHaveBeenCalledTimes(1);
  });

  it('JSON hỏng → DLQ invalid_json + commit (không retry vô nghĩa)', async () => {
    const { deps, dlqSend } = makeDeps();
    await handleMessage('{not-json', deps);
    expect(deps.score).not.toHaveBeenCalled();
    expect(dlqSend).toHaveBeenCalledTimes(1);
    expect(String(dlqSend.mock.calls[0]![0])).toContain('invalid_json');
    expect(deps.commit).toHaveBeenCalledTimes(1);
  });

  it('payload thiếu attemptId → DLQ invalid_payload + commit', async () => {
    const { deps, dlqSend } = makeDeps();
    const envelope = { ...FIXTURE, payload: { submissionId: 'x' } };
    await handleMessage(JSON.stringify(envelope), deps);
    expect(deps.score).not.toHaveBeenCalled();
    expect(String(dlqSend.mock.calls[0]![0])).toContain('invalid_payload');
    expect(deps.commit).toHaveBeenCalledTimes(1);
  });
});

describe('handleMessage — retry ×3 in-memory rồi DLQ (rule 7)', () => {
  it('thất bại 2 lần rồi thành công → retry với backoff, KHÔNG DLQ, commit đúng 1 lần', async () => {
    const delay = vi.fn(async () => undefined);
    let calls = 0;
    const { deps, dlqSend } = makeDeps({
      score: async () => {
        calls++;
        if (calls < 3) throw new Error('db transient');
      },
      delay,
    });
    await handleMessage(JSON.stringify(FIXTURE), deps);
    expect(calls).toBe(3);
    expect(delay).toHaveBeenCalledTimes(2); // backoff ×1, ×2
    expect(dlqSend).not.toHaveBeenCalled();
    expect(deps.commit).toHaveBeenCalledTimes(1);
  });

  it('thất bại 3 lần → DLQ processing_failed_after_retries + commit (không block partition)', async () => {
    const delay = vi.fn(async () => undefined);
    const { deps, dlqSend } = makeDeps({
      score: async () => {
        throw new Error('db down');
      },
      delay,
    });
    await handleMessage(JSON.stringify(FIXTURE), deps);
    expect(dlqSend).toHaveBeenCalledTimes(1);
    const dlqValue = JSON.parse(String(dlqSend.mock.calls[0]![0])) as {
      dlq: { reason: string; error: string };
      original: unknown;
    };
    expect(dlqValue.dlq.reason).toBe('processing_failed_after_retries');
    expect(dlqValue.dlq.error).toContain('db down');
    expect(dlqValue.original).toMatchObject({ type: 'exam.submitted' });
    expect(deps.commit).toHaveBeenCalledTimes(1);
  });

  it('replay score resolve bình thường (idempotent ở repo) → vẫn commit', async () => {
    const { deps, dlqSend } = makeDeps();
    await handleMessage(JSON.stringify(FIXTURE), deps);
    await handleMessage(JSON.stringify(FIXTURE), deps);
    expect(deps.commit).toHaveBeenCalledTimes(2);
  });
});
