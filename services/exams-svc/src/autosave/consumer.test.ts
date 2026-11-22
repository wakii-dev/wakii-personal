// consumer.test.ts — autosave consumer: filter-by-type (chỉ session.autosaved),
// shape guard → DLQ, guard attempt đóng (skipped_* không retry), retry ×3 →
// DLQ (conventions/09 rule 5/6/7). Golden fixture
// contracts/events/fixtures/session.autosaved.json load chung (2 đầu cùng nguồn).
import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { handleMessage, type AutosaveDeps } from './consumer.js';

const here = new URL('.', import.meta.url).pathname;
const FIXTURE = JSON.parse(
  readFileSync(here + '../../../../contracts/events/fixtures/session.autosaved.json', 'utf8'),
) as {
  type: string;
  payload: { attemptId: string; events: Array<{ questionUuid: string; payload: unknown }> };
};

function makeDeps(overrides: Partial<AutosaveDeps> = {}) {
  const apply = vi.fn(async () => 'applied' as const);
  const dlqSend = vi.fn(async () => undefined);
  const commit = vi.fn(async () => undefined);
  const log = vi.fn();
  const deps = { apply, dlq: { send: dlqSend }, commit, log, ...overrides } as AutosaveDeps & {
    apply: typeof apply;
    commit: typeof commit;
    log: typeof log;
  };
  return { deps, apply, dlqSend, commit };
}

describe('handleMessage — filter-by-type + manual commit', () => {
  it('session.autosaved (golden fixture) → apply(attemptId, events) rồi commit', async () => {
    const { deps, commit, dlqSend } = makeDeps();
    await handleMessage(JSON.stringify(FIXTURE), deps);
    expect(deps.apply).toHaveBeenCalledTimes(1);
    const [attemptId, events] = deps.apply.mock.calls[0]!;
    expect(attemptId).toBe(FIXTURE.payload.attemptId);
    expect(events).toHaveLength(FIXTURE.payload.events.length);
    expect(events[0]!.questionUuid).toBe(FIXTURE.payload.events[0]!.questionUuid);
    expect(events[0]!.payload).toEqual(FIXTURE.payload.events[0]!.payload);
    expect(commit).toHaveBeenCalledTimes(1);
    expect(dlqSend).not.toHaveBeenCalled();
  });

  it('type khác (task.created) → commit + KHÔNG apply (không loop)', async () => {
    const { deps, commit } = makeDeps();
    await handleMessage(JSON.stringify({ ...FIXTURE, type: 'task.created' }), deps);
    expect(deps.apply).not.toHaveBeenCalled();
    expect(commit).toHaveBeenCalledTimes(1);
  });

  it('JSON hỏng → DLQ invalid_json + commit (không retry vô nghĩa)', async () => {
    const { deps, dlqSend, commit } = makeDeps();
    await handleMessage('{not-json', deps);
    expect(deps.apply).not.toHaveBeenCalled();
    expect(dlqSend).toHaveBeenCalledTimes(1);
    expect(String(dlqSend.mock.calls[0]![0])).toContain('invalid_json');
    expect(commit).toHaveBeenCalledTimes(1);
  });

  it('payload thiếu attemptId / events rỗng → DLQ invalid_payload + commit', async () => {
    const { deps, dlqSend, commit } = makeDeps();
    await handleMessage(
      JSON.stringify({ ...FIXTURE, payload: { attemptId: FIXTURE.payload.attemptId, events: [] } }),
      deps,
    );
    expect(dlqSend).toHaveBeenCalledTimes(1);
    expect(String(dlqSend.mock.calls[0]![0])).toContain('invalid_payload');
    expect(commit).toHaveBeenCalledTimes(1);

    await handleMessage(JSON.stringify({ ...FIXTURE, payload: { events: FIXTURE.payload.events } }), deps);
    expect(dlqSend).toHaveBeenCalledTimes(2);
    expect(commit).toHaveBeenCalledTimes(2);
  });

  it('event thiếu questionUuid → DLQ + commit (shape lệch — không retry)', async () => {
    const { deps, dlqSend, commit } = makeDeps();
    await handleMessage(
      JSON.stringify({
        ...FIXTURE,
        payload: { attemptId: FIXTURE.payload.attemptId, events: [{ payload: 'x' }] },
      }),
      deps,
    );
    expect(deps.apply).not.toHaveBeenCalled();
    expect(dlqSend).toHaveBeenCalledTimes(1);
    expect(String(dlqSend.mock.calls[0]![0])).toContain('questionUuid');
    expect(commit).toHaveBeenCalledTimes(1);
  });

  it('attempt đã đóng (skipped_closed) → commit, KHÔNG retry KHÔNG DLQ (guard đúng)', async () => {
    const { deps, commit, dlqSend } = makeDeps({
      apply: vi.fn(async () => 'skipped_closed' as const),
    });
    await handleMessage(JSON.stringify(FIXTURE), deps);
    expect(deps.apply).toHaveBeenCalledTimes(1);
    expect(commit).toHaveBeenCalledTimes(1);
    expect(dlqSend).not.toHaveBeenCalled();
  });

  it('attempt không tồn tại (skipped_missing) → commit, không DLQ', async () => {
    const { deps, dlqSend } = makeDeps({ apply: vi.fn(async () => 'skipped_missing' as const) });
    await handleMessage(JSON.stringify(FIXTURE), deps);
    expect(deps.commit!).toHaveBeenCalledTimes(1);
    expect(dlqSend).not.toHaveBeenCalled();
  });

  it('lỗi DB → retry ×3 hết lượt → DLQ message gốc + commit (không block partition)', async () => {
    const delay = vi.fn(async () => undefined);
    const apply = vi.fn(async () => {
      throw new Error('db down');
    });
    const { deps, dlqSend, commit } = makeDeps({ apply, delay });
    await handleMessage(JSON.stringify(FIXTURE), deps);
    expect(apply).toHaveBeenCalledTimes(3);
    expect(delay).toHaveBeenCalledTimes(2);
    expect(dlqSend).toHaveBeenCalledTimes(1);
    expect(String(dlqSend.mock.calls[0]![0])).toContain('processing_failed_after_retries');
    expect(commit).toHaveBeenCalledTimes(1);
  });
});
