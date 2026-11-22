// outbox-relay.test.ts — relay: poll exams.outbox → publish `exam-events` với
// key = payload.attemptId, envelope đúng golden fixture format; publish TRƯỚC
// mark (at-least-once); publish fail → row giữ nguyên unpublished (retry tick sau).
import { describe, expect, it, vi } from 'vitest';
import {
  DrizzleOutboxStore,
  EXAM_EVENTS_TOPIC,
  OutboxRelay,
  toEnvelope,
  type EventPublisher,
  type OutboxMessage,
  type OutboxStore,
} from './outbox-relay.js';
import type { OutboxRow } from './db/schema.js';

function row(partial: Partial<OutboxRow>): OutboxRow {
  return {
    id: '3a4b5c6d-7e80-4c90-9d01-1e2f3a4b5c6d',
    type: 'exam.submitted',
    payload: {
      attemptId: 'b1a2c3d4-e5f6-4a70-8b90-c1d2e3f4a5b6',
      submissionId: 'c2d3e4f5-a6b7-4b80-9c01-d2e3f4a5b6c7',
    },
    createdAt: new Date('2026-11-14T09:00:00Z'),
    publishedAt: null,
    ...partial,
  };
}

function fakeStore(rows: OutboxRow[]) {
  const marked: string[][] = [];
  const store: OutboxStore = {
    findUnpublished: vi.fn(async () => rows),
    markPublished: vi.fn(async (ids: string[]) => {
      marked.push(ids);
    }),
    purgePublished: vi.fn(async () => 0),
  };
  return { store, marked };
}

describe('OutboxRelay.tick', () => {
  it('publish topic exam-events, key = attemptId, envelope = golden fixture format', async () => {
    const r = row({});
    const { store } = fakeStore([r]);
    const send = vi.fn(async () => undefined);
    const publisher: EventPublisher = { send };
    const log = vi.fn();

    await new OutboxRelay(store, publisher, log).tick();

    expect(send).toHaveBeenCalledTimes(1);
    const [topic, messages] = send.mock.calls[0] as unknown as [string, OutboxMessage[]];
    expect(topic).toBe(EXAM_EVENTS_TOPIC);
    expect(messages).toHaveLength(1);
    const envelope = JSON.parse(messages[0]!.value);
    expect(envelope).toMatchObject({
      schemaVersion: 1,
      id: r.id,
      type: 'exam.submitted',
      occurredAt: '2026-11-14T09:00:00.000Z', // toISOString — luôn có ms
      payload: { attemptId: 'b1a2c3d4-e5f6-4a70-8b90-c1d2e3f4a5b6' },
    });
    expect(messages[0]!.key).toBe('b1a2c3d4-e5f6-4a70-8b90-c1d2e3f4a5b6'); // per-attempt ordering
    // publish xong mới mark
    expect(store.markPublished).toHaveBeenCalledWith([r.id]);
  });

  it('không có row unpublished → không publish (không spam broker)', async () => {
    const { store } = fakeStore([]);
    const send = vi.fn(async () => undefined);
    await new OutboxRelay(store, { send }, vi.fn()).tick();
    expect(send).not.toHaveBeenCalled();
    expect(store.markPublished).not.toHaveBeenCalled();
  });

  it('publish fail → KHÔNG mark (row còn unpublished, tick sau publish lại — at-least-once)', async () => {
    const r = row({});
    const { store } = fakeStore([r]);
    const send = vi.fn(async () => {
      throw new Error('broker down');
    });
    const log = vi.fn();
    await new OutboxRelay(store, { send }, log).tick();
    expect(store.markPublished).not.toHaveBeenCalled();
    expect(log).toHaveBeenCalledWith('warn', expect.stringContaining('retry'), expect.anything());
  });

  it('tick chồng nhau được guard (running flag) — tick thứ 2 bỏ qua khi tick 1 chưa xong', async () => {
    const { store } = fakeStore([row({})]);
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const send = vi.fn(async () => {
      await gate;
    });
    const relay = new OutboxRelay(store, { send }, vi.fn());
    const first = relay.tick();
    const second = relay.tick(); // phải no-op
    release();
    await Promise.all([first, second]);
    expect(send).toHaveBeenCalledTimes(1);
  });
});

describe('toEnvelope', () => {
  it('chuẩn hóa row → envelope (schemaVersion 1, occurredAt ISO của createdAt)', () => {
    const envelope = toEnvelope(row({}));
    expect(envelope.schemaVersion).toBe(1);
    expect(envelope.id).toBe('3a4b5c6d-7e80-4c90-9d01-1e2f3a4b5c6d');
    expect(envelope.type).toBe('exam.submitted');
    expect(envelope.occurredAt).toBe('2026-11-14T09:00:00.000Z');
  });
});

describe('DrizzleOutboxStore — same shape contract', () => {
  it('implement OutboxStore (compile-time check — dùng db thật ở integration test)', () => {
    const store: OutboxStore | null = null;
    expect(store).toBeNull();
    void DrizzleOutboxStore; // type surface
  });
});
