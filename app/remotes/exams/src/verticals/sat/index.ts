// ─────────────────────────────────────────────────────────────────────────────
// Barrel vertical SAT (HOI-8 — WAVE P1 T2) — đăng ký theo pattern thpt:
// import side-effect qua barrel gốc src/index.ts (một dòng `export * from
// './verticals/sat'`). Question rendering delegate qua registry renderers của
// @wakii/question — không có per-question switch nào trong vertical này.
// ─────────────────────────────────────────────────────────────────────────────
import { SAT_TEST_TYPE, SAT_VARIANTS, type SatVariant } from './variants-model';

/** Vertical identity cho host discovery (đối xứng grade definition của thpt). */
export const SAT_VERTICAL = {
  id: 'sat',
  variants: [...SAT_VARIANTS] as SatVariant[],
  testTypes: [SAT_TEST_TYPE.R_W, SAT_TEST_TYPE.MATH],
} as const;

export * from './variants-model';
export { SatVertical } from './SatVertical';
export type {
  SatRunnerInitial,
  SatSubmitPayload,
  SatVerticalProps,
} from './SatVertical';
export { useSatExamTimer } from './useSatExamTimer';
export type { SatExamTimer, UseSatExamTimerOptions } from './useSatExamTimer';
