// flags.test.ts — cutover flags S3a T6/T7: DEFAULT-OFF (captain DoD), cohort
// ladder theo hash (T7 Step 1), read-source resolution, fail-fast env parse.
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_CUTOVER_FLAGS,
  isPilotEligible,
  loadCutoverFlags,
  pilotBucket,
  resolveReadSource,
  type CutoverFlags,
} from './flags.js';

const BASE: CutoverFlags = { ...DEFAULT_CUTOVER_FLAGS };

describe('loadCutoverFlags — default-off + fail-fast', () => {
  it('env trống → toàn bộ flag ở trạng thái an toàn TRƯỚC cutover', () => {
    const flags = loadCutoverFlags({});
    expect(flags.dualWrite).toBe(false);
    expect(flags.pilotStage).toBe('off');
    expect(flags.readSource).toBe('legacy');
    expect(flags.pilotStaff).toEqual([]);
    expect(flags.legacyBridgeUrl).toBeUndefined();
  });

  it('EXAMS_DUAL_WRITE=true thiếu bridge → throw (mirror không chạy thiếu đích)', () => {
    expect(() => loadCutoverFlags({ EXAMS_DUAL_WRITE: 'true' })).toThrow(/EXAMS_LEGACY_BRIDGE_URL/);
  });

  it('EXAMS_DUAL_WRITE=true + bridge → dualWrite on', () => {
    const flags = loadCutoverFlags({
      EXAMS_DUAL_WRITE: 'true',
      EXAMS_LEGACY_BRIDGE_URL: 'http://legacy-bridge:3005',
      EXAMS_LEGACY_BRIDGE_TOKEN: 'svc-token',
    });
    expect(flags.dualWrite).toBe(true);
    expect(flags.legacyBridgeUrl).toBe('http://legacy-bridge:3005');
    expect(flags.legacyBridgeToken).toBe('svc-token');
  });

  it('stage/readSource sai giá trị → throw (không silent fallback — conventions/06)', () => {
    expect(() => loadCutoverFlags({ EXAMS_PILOT_STAGE: 'everything' })).toThrow(/EXAMS_PILOT_STAGE/);
    expect(() => loadCutoverFlags({ EXAMS_READ_SOURCE: 'both' })).toThrow(/EXAMS_READ_SOURCE/);
  });

  it('csv allowlist/cohort parse sạch (trim + bỏ rỗng)', () => {
    const flags = loadCutoverFlags({
      EXAMS_PILOT_STAGE: 'staff',
      EXAMS_PILOT_STAFF: ' u1 , u2 ,,',
      EXAMS_PILOT_COHORT: 'class-12a,school-ab',
    });
    expect(flags.pilotStaff).toEqual(['u1', 'u2']);
    expect(flags.pilotCohorts).toEqual(['class-12a', 'school-ab']);
  });
});

describe('cohort ladder (T7 Step 1) — isPilotEligible', () => {
  it('off → KHÔNG ai (rollback = flag off)', () => {
    expect(isPilotEligible({ ...BASE, pilotStage: 'off' }, 'anyone')).toBe(false);
  });

  it('staff → chỉ allowlist', () => {
    const flags = { ...BASE, pilotStage: 'staff' as const, pilotStaff: ['staff-1'] };
    expect(isPilotEligible(flags, 'staff-1')).toBe(true);
    expect(isPilotEligible(flags, 'student-1')).toBe(false);
  });

  it('one-percent → bucket < 100 (100/10000 bp), deterministic', () => {
    const flags = { ...BASE, pilotStage: 'one-percent' as const };
    expect(pilotBucket('u-1')).toBe(pilotBucket('u-1'));
    expect(pilotBucket('u-1')).toBeGreaterThanOrEqual(0);
    expect(pilotBucket('u-1')).toBeLessThan(10000);
    // dựng corpus để assert có cả trong lẫn ngoài cohort (hash phân bố đủ tốt)
    const ids = Array.from({ length: 5000 }, (_, i) => `user-${i}`);
    const eligible = ids.filter((id) => isPilotEligible(flags, id));
    expect(eligible.length).toBeGreaterThan(0);
    expect(eligible.length).toBeLessThan(500);
    for (const id of eligible) expect(pilotBucket(id)).toBeLessThan(100);
  });

  it('cohort → membership; vertical → tất cả', () => {
    const cohort = { ...BASE, pilotStage: 'cohort' as const, pilotCohorts: ['c-12a'] };
    expect(isPilotEligible(cohort, 'c-12a')).toBe(true);
    expect(isPilotEligible(cohort, 'other')).toBe(false);
    expect(isPilotEligible({ ...BASE, pilotStage: 'vertical' }, 'anyone')).toBe(true);
  });
});

describe('resolveReadSource — reads still legacy cho tới vertical-wide (T6→T7)', () => {
  it('mọi stage trước vertical → legacy', () => {
    for (const stage of ['off', 'staff', 'one-percent', 'cohort'] as const) {
      expect(resolveReadSource({ ...BASE, pilotStage: stage }, 'u-1')).toBe('legacy');
    }
    expect(resolveReadSource({ ...BASE, readSource: 'legacy' }, 'u-1')).toBe('legacy');
  });

  it('vertical-wide → new (real exam on new stack — T7 Step 2)', () => {
    expect(resolveReadSource({ ...BASE, pilotStage: 'vertical' }, 'u-1')).toBe('new');
  });
});
