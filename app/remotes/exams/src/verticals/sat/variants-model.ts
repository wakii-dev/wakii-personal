// ─────────────────────────────────────────────────────────────────────────────
// HOI-8 — SAT variant plan model (WAVE P1 T2) — port 1:1 semantics doltech:
//   libs/modules/src/lib/sat/user-do-test/
//     do-test/models/usePageNavigator.ts        → SAT_PAGE_TYPE + initialPage
//     do-test/models/withDoTestModel.tsx        → FullTestProgressModel shape
//                                                 (2 section × 2 module, cursor)
//     do-test/components/SubmitSATSection.tsx   → advanceAfterSubmit
//     do-test/models/withInDoTestAfterTimeBreak.tsx / withSubmitSectionWhenTimeOver.tsx
//   libs/domains/sat/src/lib/shared/constant.ts → mọi hằng số (32/35 · 27/22 ·
//                                                 section ×2 · mode Adaptive)
// Pure logic KHÔNG React — UI chrome ở SatVertical.tsx, test ở sat.spec.ts.
// ─────────────────────────────────────────────────────────────────────────────

// ── Constants — mirror sat/shared/constant.ts (doltech) ─────────────────────

export const SAT_TEST_TYPE = {
  R_W: 'R_W',
  MATH: 'MATH',
} as const;
export type SatTestType = keyof typeof SAT_TEST_TYPE;

/** Thời lượng 1 module (phút) — digital SAT: RW 32 · Math 35. */
export const SAT_TEST_TYPE_TO_TIME_LIMIT_IN_MINUTES: Record<SatTestType, number> = {
  R_W: 32,
  MATH: 35,
};

/** Số câu 1 module — RW 27 · Math 22. */
export const SAT_TEST_TYPE_TO_NUM_OF_QUESTIONS: Record<SatTestType, number> = {
  R_W: 27,
  MATH: 22,
};

/** Section-test = cả 2 module trong MỘT countdown → thời lượng ×2 (64/70). */
export const SAT_TEST_TYPE_TO_SECTION_TEST_TIME_LIMIT_IN_MINUTES: Record<SatTestType, number> = {
  R_W: SAT_TEST_TYPE_TO_TIME_LIMIT_IN_MINUTES.R_W * 2,
  MATH: SAT_TEST_TYPE_TO_TIME_LIMIT_IN_MINUTES.MATH * 2,
};

export const SAT_SECTION_TEST_MODE = {
  ADAPTIVE: 'ADAPTIVE',
  NON_ADAPTIVE: 'NON_ADAPTIVE',
} as const;
export type SatSectionTestMode = keyof typeof SAT_SECTION_TEST_MODE;

export const SAT_SECTION_TEST_MODE_TO_DISPLAY_NAME: Record<SatSectionTestMode, string> = {
  ADAPTIVE: 'Adaptive',
  NON_ADAPTIVE: 'Non-Adaptive',
};

/** doltech feed breakTime.timeLimit từ server — digital SAT chuẩn 10 phút. */
export const SAT_BREAK_TIME_IN_MINUTES = 10;

export const SAT_TEST_TYPE_TO_LABEL: Record<SatTestType, string> = {
  R_W: 'Reading & Writing',
  MATH: 'Math',
};

// ── Section identity (do-section-test: sectionId → testType) ────────────────

export const SAT_SECTION_IDS = ['reading-writing', 'math'] as const;
export type SatSectionId = (typeof SAT_SECTION_IDS)[number];

const SECTION_ID_TO_TEST_TYPE: Record<SatSectionId, SatTestType> = {
  'reading-writing': SAT_TEST_TYPE.R_W,
  math: SAT_TEST_TYPE.MATH,
};

// ── Page machine — PAGE_TYPE (usePageNavigator.ts) ──────────────────────────

export const SAT_PAGE_TYPE = {
  TEST_INTRODUCTION: 'TEST_INTRODUCTION',
  DO_TEST: 'DO_TEST',
  SUBMITTING_TEST: 'SUBMITTING_TEST',
  BREAK_TIME: 'BREAK_TIME',
  FINISHED_TEST: 'FINISHED_TEST',
} as const;
export type SatPageType = keyof typeof SAT_PAGE_TYPE;

// ── Variants ─────────────────────────────────────────────────────────────────

export const SAT_VARIANTS = ['full', 'module', 'section'] as const;
export type SatVariant = (typeof SAT_VARIANTS)[number];

export type SatStepKind = 'module' | 'break';
export type SatTimerDirection = 'backward' | 'forward';

export interface SatPlanStep {
  stepId: string;
  kind: SatStepKind;
  testType: SatTestType;
  /** Index section trong full test (0 = R_W · 1 = MATH) — moduleIndex theo section. */
  sectionIndex: number;
  moduleIndex: number;
  /** Countdown của step (giây) — module/section tự mang TimeLimit riêng. */
  durationSec: number;
  /** Break = 0 (không có câu hỏi). */
  questionCount: number;
  label: string;
}

export interface SatVariantPlan {
  variant: SatVariant;
  /** Chuỗi tuần tự cursor đi qua — full: [RW m0, RW m1, break, MATH m0, MATH m1]. */
  steps: SatPlanStep[];
  /** Tổng câu hỏi của plan. */
  totalQuestions: number;
  /** Tổng thời lượng LÀM BÀI (không tính break) — giây. */
  durationSec: number;
  /** backward = countdown (đúng đề) · forward = count-up (practice fallback). */
  timerDirection: SatTimerDirection;
}

export interface SatPlanOptions {
  /** Override server-fed (DoSATSectionTest/DoSATModuleTest nhận timeLimitInMinutes từ data). */
  durationSec?: number;
  /** Practice không ép giờ → count-up fallback (mandate HOI-8). */
  practice?: boolean;
}

export interface SatModulePlanOptions extends SatPlanOptions {
  testType?: SatTestType;
}

export interface SatSectionPlanOptions extends SatPlanOptions {
  sectionId: SatSectionId;
  /** ADAPTIVE (mặc định doltech section-test) | NON_ADAPTIVE — chỉ hiển thị. */
  mode?: SatSectionTestMode;
}

// ── Builders ─────────────────────────────────────────────────────────────────

const MIN = 60;

function moduleStep(
  variant: SatVariant,
  testType: SatTestType,
  sectionIndex: number,
  moduleIndex: number,
  durationSec: number,
): SatPlanStep {
  const typeName = SAT_TEST_TYPE_TO_LABEL[testType];
  // Digital SAT: "Reading and Writing — Module 1". Module/section variant đứng
  // đơn lập → label không gắn số module.
  const label =
    variant === 'full' ? `${typeName} — Module ${moduleIndex + 1}` : typeName;
  return {
    stepId: `${variant}-s${sectionIndex}-m${moduleIndex}-${testType}`,
    kind: 'module',
    testType,
    sectionIndex,
    moduleIndex,
    durationSec,
    questionCount: SAT_TEST_TYPE_TO_NUM_OF_QUESTIONS[testType],
    label,
  };
}

function breakStep(sectionIndex: number): SatPlanStep {
  return {
    stepId: `break-s${sectionIndex}`,
    kind: 'break',
    testType: SAT_TEST_TYPE.MATH, // break nằm TRƯỚC section Math (RW→Math)
    sectionIndex,
    moduleIndex: 0,
    durationSec: SAT_BREAK_TIME_IN_MINUTES * MIN,
    questionCount: 0,
    label: 'Break',
  };
}

function finalize(
  variant: SatVariant,
  steps: SatPlanStep[],
  timerDirection: SatTimerDirection,
): SatVariantPlan {
  return {
    variant,
    steps,
    totalQuestions: steps.reduce((sum, s) => sum + s.questionCount, 0),
    durationSec: steps.reduce((sum, s) => sum + (s.kind === 'module' ? s.durationSec : 0), 0),
    timerDirection,
  };
}

/**
 * variantPlan('full') → sequential modules [RW, RW, M1, M2] (2 section × 2
 * module — FullTestProgressModel), break 10' giữa 2 section.
 * variantPlan('module', {testType}) → 1 subject block.
 * variantPlan('section', {sectionId}) → single-section plan MANG durationSec
 * riêng (64'/70' = 2 module chung 1 countdown).
 */
export function variantPlan(variant: 'full', opts?: SatPlanOptions): SatVariantPlan;
export function variantPlan(variant: 'module', opts?: SatModulePlanOptions): SatVariantPlan;
export function variantPlan(variant: 'section', opts: SatSectionPlanOptions): SatVariantPlan;
export function variantPlan(
  variant: SatVariant,
  opts?: SatModulePlanOptions & Partial<SatSectionPlanOptions>,
): SatVariantPlan {
  const direction: SatTimerDirection = opts?.practice ? 'forward' : 'backward';

  if (variant === 'full') {
    const steps: SatPlanStep[] = [
      moduleStep('full', SAT_TEST_TYPE.R_W, 0, 0, SAT_TEST_TYPE_TO_TIME_LIMIT_IN_MINUTES.R_W * MIN),
      moduleStep('full', SAT_TEST_TYPE.R_W, 0, 1, SAT_TEST_TYPE_TO_TIME_LIMIT_IN_MINUTES.R_W * MIN),
      breakStep(1),
      moduleStep('full', SAT_TEST_TYPE.MATH, 1, 0, SAT_TEST_TYPE_TO_TIME_LIMIT_IN_MINUTES.MATH * MIN),
      moduleStep('full', SAT_TEST_TYPE.MATH, 1, 1, SAT_TEST_TYPE_TO_TIME_LIMIT_IN_MINUTES.MATH * MIN),
    ];
    return finalize('full', steps, direction);
  }

  if (variant === 'module') {
    const testType = opts?.testType ?? SAT_TEST_TYPE.R_W;
    const duration = opts?.durationSec ?? SAT_TEST_TYPE_TO_TIME_LIMIT_IN_MINUTES[testType] * MIN;
    return finalize('module', [moduleStep('module', testType, 0, 0, duration)], direction);
  }

  // section
  const sectionId = opts?.sectionId;
  const testType = SECTION_ID_TO_TEST_TYPE[sectionId as SatSectionId];
  if (!testType) {
    // loud-fail — registry ethos (không silent-default như legacy)
    throw new Error(`unknown SAT section "${String(sectionId)}" — dùng: ${SAT_SECTION_IDS.join(' · ')}`);
  }
  const duration =
    opts?.durationSec ?? SAT_TEST_TYPE_TO_SECTION_TEST_TIME_LIMIT_IN_MINUTES[testType] * MIN;
  const step = moduleStep('section', testType, 0, 0, duration);
  // Section-test gom 2 module chung 1 countdown → số câu ×2.
  step.questionCount = SAT_TEST_TYPE_TO_NUM_OF_QUESTIONS[testType] * 2;
  const mode = opts?.mode ?? SAT_SECTION_TEST_MODE.ADAPTIVE;
  step.label = `${SAT_TEST_TYPE_TO_LABEL[testType]} — ${SAT_SECTION_TEST_MODE_TO_DISPLAY_NAME[mode]}`;
  return finalize('section', [step], direction);
}

// ── Page machine transitions ────────────────────────────────────────────────

export interface SatProgressState {
  /** DO_TEST_PROGRESS doltech: NOT_STARTED | IN_PROGRESS | COMPLETED. */
  progress: 'NOT_STARTED' | 'IN_PROGRESS' | 'COMPLETED';
  breakTimeEnabled?: boolean;
}

/** getCurrentPage (withDoTestModel.tsx): NOT_STARTED → intro · break → break · còn lại DO_TEST. */
export function initialPage(plan: SatVariantPlan, state: SatProgressState): SatPageType {
  if (state.progress === 'NOT_STARTED') return SAT_PAGE_TYPE.TEST_INTRODUCTION;
  if (state.breakTimeEnabled) return SAT_PAGE_TYPE.BREAK_TIME;
  return SAT_PAGE_TYPE.DO_TEST;
}

export interface SatAdvance {
  page: SatPageType;
  /** Cursor step KẾ TIẾP (step vừa xong vẫn giữ cursor cũ khi FINISHED). */
  cursor: number;
}

/**
 * SubmitSATSection.tsx: submit xong module tại `cursor` →
 *  - module cuối của plan  → FINISHED_TEST (inTestFinished)
 *  - step kế là break      → BREAK_TIME (currentIndex===0 của section mới)
 *  - break hết giờ/resume  → DO_TEST module kế (withInDoTestAfterTimeBreak)
 *  - còn lại (cùng section)→ DO_TEST module kế, KHÔNG quay lại intro.
 */
export function advanceAfterSubmit(plan: SatVariantPlan, cursor: number): SatAdvance {
  const step = plan.steps[cursor];
  if (!step) throw new Error(`no SAT plan step at cursor ${cursor}`);

  const next = plan.steps[cursor + 1];
  if (!next) return { page: SAT_PAGE_TYPE.FINISHED_TEST, cursor };
  if (next.kind === 'break') return { page: SAT_PAGE_TYPE.BREAK_TIME, cursor: cursor + 1 };
  return { page: SAT_PAGE_TYPE.DO_TEST, cursor: cursor + 1 };
}
