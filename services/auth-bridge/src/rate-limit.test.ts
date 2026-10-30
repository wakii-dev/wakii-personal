// rate-limit.test.ts — token bucket in-memory (ENRICH captain S2-T3): burst 10,
// refill 5/s, sweep dọn bucket IP vắng. Deterministic qua tham số now.
import { describe, expect, it } from 'vitest';
import { RATE_LIMIT_BURST, RATE_LIMIT_RPS, tokenBucketStore } from './rate-limit.js';

describe('tokenBucketStore', () => {
  it('burst cho qua đúng RATE_LIMIT_BURST request rồi chặn', () => {
    const store = tokenBucketStore();
    const results = Array.from({ length: RATE_LIMIT_BURST + 3 }, () => store.take('1.2.3.4', 1_000_000));
    expect(results).toEqual([...Array(RATE_LIMIT_BURST).fill(true), false, false, false]);
  });

  it('refill 5 tokens/giây (mirror gateway zone=bridge)', () => {
    const store = tokenBucketStore();
    for (let i = 0; i < RATE_LIMIT_BURST; i++) expect(store.take('ip', 1_000_000)).toBe(true);
    expect(store.take('ip', 1_000_000)).toBe(false); // rỗng
    // sau 1 giây refill đủ 5 token mới
    expect(store.take('ip', 1_000_000 + 1000)).toBe(true);
    expect(store.take('ip', 1_000_000 + 1000)).toBe(true);
    expect(store.take('ip', 1_000_000 + 1000)).toBe(true);
    expect(store.take('ip', 1_000_000 + 1000)).toBe(true);
    expect(store.take('ip', 1_000_000 + 1000)).toBe(true);
    expect(store.take('ip', 1_000_000 + 1000)).toBe(false); // hết lần refill thứ 5
  });

  it('bucket theo IP — IP khác không bị shared bucket', () => {
    const store = tokenBucketStore();
    for (let i = 0; i < RATE_LIMIT_BURST; i++) expect(store.take('1.1.1.1', 1)).toBe(true);
    expect(store.take('1.1.1.1', 1)).toBe(false);
    expect(store.take('2.2.2.2', 1)).toBe(true); // IP khác vẫn full bucket
  });

  it('sweep xoá bucket IP vắng quá TTL', () => {
    const store = tokenBucketStore();
    store.take('gone', 0);
    expect(store.size()).toBe(1);
    store.sweep(10 * 60 * 1000 + 1); // quá BUCKET_TTL_MS
    expect(store.size()).toBe(0);
  });
});
