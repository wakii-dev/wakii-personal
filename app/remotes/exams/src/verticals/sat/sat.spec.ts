// ─────────────────────────────────────────────────────────────────────────────
// HOI-8 — SAT vertical golden test (WAVE P1 T2).
//
// Neo bất biến port 1:1 từ doltech libs/modules/src/lib/sat/user-do-test:
//  - do-test/models/usePageNavigator.ts (PAGE_TYPE machine + getCurrentPage)
//  - do-test/components/SubmitSATSection.tsx (advance sau mỗi module submit)
//  - libs/domains/sat/src/lib/shared/constant.ts (32/35 min · 27/22 câu ·
//    section-test ×2 = 64/70 min)
// Test thuần logic node (không kéo React) — UI chrome do tsc typecheck.
// ─────────────────────────────────────────────────────────────────────────────
import { describe, expect, it } from 'vitest';

import {
  SAT_BREAK_TIME_IN_MINUTES,
  SAT_PAGE_TYPE,
  SAT_TEST_TYPE_TO_NUM_OF_QUESTIONS,
  SAT_TEST_TYPE_TO_SECTION_TEST_TIME_LIMIT_IN_MINUTES,
  SAT_TEST_TYPE_TO_TIME_LIMIT_IN_MINUTES,
  advanceAfterSubmit,
  initialPage,
  variantPlan,
} from './variants-model';

const MIN = 60;

describe('SAT variants-model — doltech constants 1:1 (sat/shared/constant.ts)', () => {
  it('module time limits: R_W 32 phút · MATH 35 phút', () => {
    expect(SAT_TEST_TYPE_TO_TIME_LIMIT_IN_MINUTES.R_W).toBe(32);
    expect(SAT_TEST_TYPE_TO_TIME_LIMIT_IN_MINUTES.MATH).toBe(35);
  });

  it('số câu mỗi module: R_W 27 · MATH 22', () => {
    expect(SAT_TEST_TYPE_TO_NUM_OF_QUESTIONS.R_W).toBe(27);
    expect(SAT_TEST_TYPE_TO_NUM_OF_QUESTIONS.MATH).toBe(22);
  });

  it('section-test time limit = module × 2: R_W 64 · MATH 70', () => {
    expect(SAT_TEST_TYPE_TO_SECTION_TEST_TIME_LIMIT_IN_MINUTES.R_W).toBe(
      SAT_TEST_TYPE_TO_TIME_LIMIT_IN_MINUTES.R_W * 2,
    );
    expect(SAT_TEST_TYPE_TO_SECTION_TEST_TIME_LIMIT_IN_MINUTES.MATH).toBe(70);
  });
});

describe('variantPlan(full) — sequential modules [RW, RW, M1, M2]', () => {
  const plan = variantPlan('full');

  it('đúng chuỗi module + break giữa 2 section (SubmitSATSection: currentIndex===0 → inBreakTime)', () => {
    expect(plan.steps.map((s) => `${s.testType}:${s.kind}`)).toEqual([
      'R_W:module',
      'R_W:module',
      'MATH:break', // break đứng TRƯỚC module 0 của section mới
      'MATH:module',
      'MATH:module',
    ]);
    // module sequence theo mandate: [RW, RW, M1, M2]
    expect(plan.steps.filter((s) => s.kind === 'module').map((s) => s.testType)).toEqual([
      'R_W',
      'R_W',
      'MATH',
      'MATH',
    ]);
  });

  it('mỗi module mang countdown riêng (TimeLimitModel per currentTest)', () => {
    const modules = plan.steps.filter((s) => s.kind === 'module');
    expect(modules.map((s) => s.durationSec)).toEqual([32 * MIN, 32 * MIN, 35 * MIN, 35 * MIN]);
    expect(modules.map((s) => s.questionCount)).toEqual([27, 27, 22, 22]);
    // isLastModule doltech: moduleIndex===1 && sectionIndex===1
    expect(modules.map((s) => [s.sectionIndex, s.moduleIndex])).toEqual([
      [0, 0],
      [0, 1],
      [1, 0],
      [1, 1],
    ]);
  });

  it('break = 10 phút countdown, không có câu hỏi', () => {
    const breakStep = plan.steps[2];
    expect(breakStep.kind).toBe('break');
    expect(breakStep.durationSec).toBe(SAT_BREAK_TIME_IN_MINUTES * MIN);
    expect(SAT_BREAK_TIME_IN_MINUTES).toBe(10);
    expect(breakStep.questionCount).toBe(0);
  });

  it('tổng toàn bài: 98 câu · 134 phút làm bài (không tính break)', () => {
    expect(plan.totalQuestions).toBe(2 * 27 + 2 * 22);
    expect(plan.durationSec).toBe((2 * 32 + 2 * 35) * MIN);
  });

  it('timer mặc định countdown (backward)', () => {
    expect(plan.timerDirection).toBe('backward');
  });
});

describe('variantPlan(section) — single-section plan với durationSec riêng', () => {
  it('section reading-writing: 1 step, 64 phút = 3840s, 54 câu', () => {
    const plan = variantPlan('section', { sectionId: 'reading-writing' });
    expect(plan.steps).toHaveLength(1);
    expect(plan.steps[0].testType).toBe('R_W');
    expect(plan.steps[0].durationSec).toBe(64 * MIN);
    expect(plan.steps[0].questionCount).toBe(54);
    expect(plan.durationSec).toBe(64 * MIN);
  });

  it('section math: 70 phút, 44 câu', () => {
    const plan = variantPlan('section', { sectionId: 'math' });
    expect(plan.steps[0].durationSec).toBe(70 * MIN);
    expect(plan.steps[0].questionCount).toBe(44);
  });

  it('server-fed override (DoSATSectionTest nhận timeLimitInMinutes từ data) thắng default', () => {
    const plan = variantPlan('section', {
      sectionId: 'reading-writing',
      durationSec: 20 * MIN,
    });
    expect(plan.steps[0].durationSec).toBe(20 * MIN);
  });

  it('sectionId lạ → throw LOUD (registry ethos, không silent-default)', () => {
    expect(() => variantPlan('section', { sectionId: 'ielts' as never })).toThrow(/unknown SAT section/);
  });
});

describe('variantPlan(module) — single subject block (TestTypeEnum.MODULE_TEST)', () => {
  it('module R_W: 32 phút 27 câu · module MATH: 35 phút 22 câu', () => {
    expect(variantPlan('module', { testType: 'R_W' }).steps[0].durationSec).toBe(32 * MIN);
    expect(variantPlan('module', { testType: 'R_W' }).steps[0].questionCount).toBe(27);
    expect(variantPlan('module', { testType: 'MATH' }).steps[0].durationSec).toBe(35 * MIN);
    expect(variantPlan('module', { testType: 'MATH' }).steps[0].questionCount).toBe(22);
  });

  it('practice → count-up fallback (direction forward)', () => {
    expect(variantPlan('module', { testType: 'MATH', practice: true }).timerDirection).toBe(
      'forward',
    );
  });
});

describe('page machine — port usePageNavigator + SubmitSATSection + getCurrentPage', () => {
  const full = variantPlan('full');

  it('initialPage: NOT_STARTED → intro · resumed → DO_TEST · breakTimeEnabled → break', () => {
    expect(initialPage(full, { progress: 'NOT_STARTED' })).toBe(SAT_PAGE_TYPE.TEST_INTRODUCTION);
    expect(initialPage(full, { progress: 'IN_PROGRESS' })).toBe(SAT_PAGE_TYPE.DO_TEST);
    expect(initialPage(full, { progress: 'IN_PROGRESS', breakTimeEnabled: true })).toBe(
      SAT_PAGE_TYPE.BREAK_TIME,
    );
  });

  it('advanceAfterSubmit trong cùng section → thẳng DO_TEST (không intro)', () => {
    const next = advanceAfterSubmit(full, 0); // xong R_W module 1
    expect(next.page).toBe(SAT_PAGE_TYPE.DO_TEST);
    expect(full.steps[next.cursor].testType).toBe('R_W');
    expect(full.steps[next.cursor].moduleIndex).toBe(1);
  });

  it('advanceAfterSubmit cuối section → BREAK_TIME đứng trước section mới', () => {
    const next = advanceAfterSubmit(full, 1); // xong R_W module 2
    expect(next.page).toBe(SAT_PAGE_TYPE.BREAK_TIME);
    expect(full.steps[next.cursor].kind).toBe('break');
  });

  it('hết break → DO_TEST module 0 của section MATH (withInDoTestAfterTimeBreak)', () => {
    const atBreak = advanceAfterSubmit(full, 1);
    const next = advanceAfterSubmit(full, atBreak.cursor); // break "submit" = resume
    expect(next.page).toBe(SAT_PAGE_TYPE.DO_TEST);
    expect(full.steps[next.cursor].testType).toBe('MATH');
    expect(full.steps[next.cursor].moduleIndex).toBe(0);
  });

  it('module CUỐI (isLastModule: moduleIndex 1 · sectionIndex 1) → FINISHED_TEST', () => {
    expect(advanceAfterSubmit(full, 4).page).toBe(SAT_PAGE_TYPE.FINISHED_TEST);
  });

  it('section/module variant: submit duy nhất step → FINISHED_TEST ngay', () => {
    expect(advanceAfterSubmit(variantPlan('section', { sectionId: 'math' }), 0).page).toBe(
      SAT_PAGE_TYPE.FINISHED_TEST,
    );
  });
});
