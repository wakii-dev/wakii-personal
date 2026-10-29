import { describe, it, expect } from 'vitest';
import { resolveFlags, type FlagConfigFile } from './flags';

// Slice 0 Task 5 — the strangler's steering wheel (spec §16.1).
// Deterministic per-user bucketing; rollout semantics locked here.
describe('resolveFlags', () => {
  const file = (flags: Record<string, any>): FlagConfigFile => ({ version: 1, flags });

  it('rollout=100 → mọi user đều được bật', () => {
    expect(resolveFlags(file({ pilot: { rollout: 100, hashKey: 'userId' } }), 'u1').pilot).toBe(true);
    expect(resolveFlags(file({ pilot: { rollout: 100, hashKey: 'userId' } }), 'u999').pilot).toBe(true);
  });

  it('rollout=0 → không ai được bật', () => {
    expect(resolveFlags(file({ pilot: { rollout: 0 } }), 'u1').pilot).toBe(false);
  });

  it('deterministic: cùng user + config → cùng kết quả, mọi lần', () => {
    const cfg = file({ pilot: { rollout: 50, hashKey: 'userId' } });
    const a = resolveFlags(cfg, 'user-42').pilot;
    for (let i = 0; i < 10; i++) expect(resolveFlags(cfg, 'user-42').pilot).toBe(a);
  });

  it('rollout=50 phủ gần nửa population (1000 users, sai số ±10%)', () => {
    const cfg = file({ pilot: { rollout: 50, hashKey: 'userId' } });
    const on = Array.from({ length: 1000 }, (_, i) => resolveFlags(cfg, `u${i}`).pilot).filter(Boolean).length;
    expect(on).toBeGreaterThan(400);
    expect(on).toBeLessThan(600);
  });

  it('đổi hashKey đổi bucket — cohort độc lập (kỳ vọng ≈18%: r1+r2−2·r1·r2)', () => {
    const a = file({ pilot: { rollout: 10, hashKey: 'userId' } });
    const b = file({ pilot: { rollout: 10, hashKey: 'experiment-x' } });
    const diffs = Array.from({ length: 100 }, (_, i) => resolveFlags(a, `u${i}`).pilot !== resolveFlags(b, `u${i}`).pilot).filter(Boolean).length;
    // hai cohort 10% độc lập: P(khác nhau) = 0.1+0.1−2(0.1)(0.1) = 0.18
    // 100 mẫu → binomial sd ≈ 3.8 → dải an toàn [10, 26]
    expect(diffs).toBeGreaterThan(10);
    expect(diffs).toBeLessThan(26);
  });
});
