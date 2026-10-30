// consumer.test.ts — logic xử lý message của grading consumer (VU-66/T4), không
// broker: handleMessage pure với fake deps (mẫu compensation-consumer.test.ts).
// Fixture load CHUNG contracts/events/fixtures (grading-events.md — 2 đầu cùng
// nguồn sự thật). Idempotency theo envelope id mirror ở GradingJobStore thật.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { handleMessage, type GradingConsumerDeps } from './consumer.js';
import { GradingJobStore } from '../routes/grading.js';
import { FakeGradingProvider } from './fake.js';
import type { GradingProvider } from './provider.js';

const here = dirname(fileURLToPath(import.meta.url));
const FIXTURES = resolve(here, '../../../../contracts/events/fixtures');

function loadFixtureRaw(name: string): string {
  return readFileSync(resolve(FIXTURES, `${name}.json`), 'utf8');
}

function fakeDeps(
  providers: readonly GradingProvider[] = [new FakeGradingProvider()],
): GradingConsumerDeps & {
  store: GradingJobStore;
  commits: number;
  dlqMessages: string[];
} {
  const ret = {
    store: new GradingJobStore(),
    commits: 0,
    dlqMessages: [] as string[],
  };
  const deps: GradingConsumerDeps = {
    store: ret.store,
    providers,
    dlq: {
      async send(value: string) {
        ret.dlqMessages.push(value);
      },
    },
    commit: async () => {
      ret.commits++;
    },
    delay: async () => {}, // instant — test không chờ backoff
    log: () => {},
  };
  return Object.assign(ret, deps);
}

async function waitFor(predicate: () => boolean): Promise<void> {
  for (let i = 0; i < 80; i++) {
    if (predicate()) return;
    await new Promise((r) => setTimeout(r, 25));
  }
  throw new Error('job không settle sau 2s — fake provider phải gần-tức-thời');
}

describe('grading consumer — grading.requested (grading-events.md)', () => {
  it('golden fixture → job ghi vào store, done qua fake provider + commit SAU store-write', async () => {
    const fixture = JSON.parse(loadFixtureRaw('grading.requested')) as {
      id: string;
      payload: { attemptId: string; kind: string };
    };
    const deps = fakeDeps();
    await handleMessage(loadFixtureRaw('grading.requested'), deps);

    const job = deps.store.getByEvent(fixture.id);
    expect(job).toBeDefined();
    expect(job?.attemptId).toBe(fixture.payload.attemptId);
    expect(job?.kind).toBe(fixture.payload.kind);
    await waitFor(() => deps.store.getByEvent(fixture.id)?.status === 'done');
    const done = deps.store.getByEvent(fixture.id)!;
    expect(done.result?.score).toBeGreaterThanOrEqual(0);
    expect(done.result?.score).toBeLessThanOrEqual(100);
    expect(done.provider).toBe('fake');
    expect(deps.commits).toBe(1); // manual commit SAU khi job ghi vào store
    expect(deps.dlqMessages).toHaveLength(0);
  });

  it('REPLAY cùng event → KHÔNG sinh job thứ hai (idempotent eventId — vẫn 1 job)', async () => {
    const fixture = JSON.parse(loadFixtureRaw('grading.requested')) as { id: string };
    const deps = fakeDeps();
    await handleMessage(loadFixtureRaw('grading.requested'), deps);
    await waitFor(() => deps.store.getByEvent(fixture.id)?.status === 'done');

    await handleMessage(loadFixtureRaw('grading.requested'), deps); // at-least-once replay

    expect(deps.store.size).toBe(1); // dedupe — KHÔNG dùng attemptId làm khóa
    expect(deps.commits).toBe(2); // offset vẫn tiến
    expect(deps.dlqMessages).toHaveLength(0);
  });

  it('type khác (task.created fixture) → KHÔNG xử lý, vẫn commit (filter-by-type)', async () => {
    const deps = fakeDeps();
    await handleMessage(loadFixtureRaw('task.created'), deps);

    expect(deps.store.size).toBe(0);
    expect(deps.commits).toBe(1);
    expect(deps.dlqMessages).toHaveLength(0);
  });

  it('JSON hỏng → thẳng DLQ (message gốc) + commit, không retry', async () => {
    const deps = fakeDeps();
    await handleMessage('{not-json', deps);

    expect(deps.store.size).toBe(0);
    expect(deps.dlqMessages).toHaveLength(1);
    expect(deps.dlqMessages[0]).toContain('invalid_json');
    expect(deps.dlqMessages[0]).toContain('{not-json');
    expect(deps.commits).toBe(1);
  });

  it('payload thiếu attemptId → DLQ invalid_payload, không retry', async () => {
    const deps = fakeDeps();
    const bad = JSON.stringify({
      schemaVersion: 1,
      id: crypto.randomUUID(),
      type: 'grading.requested',
      occurredAt: '2026-10-30T07:00:00Z',
      payload: { kind: 'speaking', prompt: 'Describe' }, // thiếu attemptId
    });
    await handleMessage(bad, deps);

    expect(deps.store.size).toBe(0);
    expect(deps.dlqMessages).toHaveLength(1);
    expect(deps.dlqMessages[0]).toContain('invalid_payload');
    expect(deps.commits).toBe(1);
  });

  it('envelope thiếu id → DLQ invalid_payload (id là khóa idempotency — grading-events.md)', async () => {
    const deps = fakeDeps();
    const bad = JSON.stringify({
      schemaVersion: 1,
      type: 'grading.requested',
      occurredAt: '2026-10-30T07:00:00Z',
      payload: { attemptId: 'a-1', kind: 'speaking', prompt: 'Describe' },
    });
    await handleMessage(bad, deps);

    expect(deps.store.size).toBe(0);
    expect(deps.dlqMessages).toHaveLength(1);
    expect(deps.dlqMessages[0]).toContain('invalid_payload');
    expect(deps.commits).toBe(1);
  });

  it('kind không có provider → DLQ no_provider (retry vô nghĩa), không job', async () => {
    const deps = fakeDeps([new FakeGradingProvider()]); // fake chỉ có speaking|writing|reasoning
    const bad = JSON.stringify({
      schemaVersion: 1,
      id: crypto.randomUUID(),
      type: 'grading.requested',
      occurredAt: '2026-10-30T07:00:00Z',
      payload: { attemptId: 'a-1', kind: 'listening', prompt: 'Describe' },
    });
    await handleMessage(bad, deps);

    expect(deps.store.size).toBe(0);
    expect(deps.dlqMessages).toHaveLength(1);
    expect(deps.dlqMessages[0]).toContain('no_provider');
    expect(deps.commits).toBe(1);
  });

  it('provider grade fail → job failed (trạng thái nhìn qua handle), KHÔNG DLQ', async () => {
    const fixture = JSON.parse(loadFixtureRaw('grading.requested')) as { id: string };
    const boom: GradingProvider = {
      name: 'boom',
      kinds: ['speaking', 'writing', 'reasoning'],
      grade: async () => {
        throw new Error('provider exploded');
      },
    };
    const deps = fakeDeps([boom]);
    await handleMessage(loadFixtureRaw('grading.requested'), deps);

    await waitFor(() => deps.store.getByEvent(fixture.id)?.status === 'failed');
    const failed = deps.store.getByEvent(fixture.id)!;
    expect(failed.error).toContain('provider exploded');
    expect(deps.dlqMessages).toHaveLength(0); // lỗi provider = trạng thái job, không poison message
    expect(deps.commits).toBe(1);
  });

  it('store fail ×3 → retry đúng 3 lần rồi DLQ (message gốc + metadata) + commit', async () => {
    const fixture = JSON.parse(loadFixtureRaw('grading.requested')) as Record<string, unknown>;
    const deps = fakeDeps();
    const original = deps.store.createFromEvent.bind(deps.store);
    let fails = 99;
    deps.store.createFromEvent = ((id: string, input: Parameters<typeof original>[1]) => {
      if (fails > 0) {
        fails--;
        throw new Error('store transient error');
      }
      return original(id, input);
    }) as typeof deps.store.createFromEvent;
    await handleMessage(loadFixtureRaw('grading.requested'), deps);

    expect(deps.dlqMessages).toHaveLength(1);
    const dlq = JSON.parse(deps.dlqMessages[0]) as {
      dlq: { reason: string; error: string };
      original: Record<string, unknown>;
    };
    expect(dlq.dlq.reason).toBe('processing_failed_after_retries');
    expect(dlq.dlq.error).toContain('store transient error');
    expect(dlq.original).toEqual(fixture); // message GỐC giữ nguyên (task-events.md)
    expect(deps.commits).toBe(1); // KHÔNG block partition — commit sau DLQ
  });
});
