// ─────────────────────────────────────────────────────────────────────────────
// @wakii/question-exercise — renderer registry (HOI-9 batch 1).
//
// Mirror architecture của app/shared/question/src/registry.ts: map thay switch,
// resolve-thiếu = THROW LOUD (không silent default). Def mang componentKey
// (trace về file renderer) + valueContract (mirror EXERCISE_VALUE_CONTRACTS
// trong types.ts — spec chốt 2 nguồn không được lệch nhau).
// ─────────────────────────────────────────────────────────────────────────────

import type { ExerciseQuestionType, ExerciseValueContract } from './types';

/**
 * Props chung của mọi renderer exercise — controlled `value`/`onChange` đúng
 * value contract của type (xem types.ts). Renderer tự narrow `question` về
 * type của nó. `disabled` = review/locked: vẫn render giá trị hiện tại,
 * chặn interaction (review screens TÁI DỤNG renderer).
 */
export interface ExerciseRendererProps {
  question: import('./types').AnyExerciseQuestion;
  /** Giá trị hiện tại — shape theo value contract của type. */
  value: unknown;
  /** Emit đáp án mới — host lưu thẳng theo page/question id. */
  onChange: (next: unknown) => void;
  /** Review/locked — chặn interaction, vẫn hiển thị lựa chọn hiện tại. */
  disabled?: boolean;
}

/** Component type lưu trong registry (generic-erased — renderer tự narrow). */
export type ExerciseComponent = import('react').ComponentType<ExerciseRendererProps>;

/** Định nghĩa 1 renderer exercise đã đăng ký. */
export interface ExerciseRendererDef {
  /** Key file component trong src/renderers/ — trace/lazy-load. */
  componentKey: string;
  /** Mirror EXERCISE_VALUE_CONTRACTS[id] — payload onChange shape gì. */
  valueContract: ExerciseValueContract;
  /** Component responsive-first (policy question/: không nhân bản mobile). */
  Component?: ExerciseComponent;
}

const renderers = new Map<string, ExerciseRendererDef>();

/** Đăng ký renderer cho 1 exercise question type — gọi lúc boot từ renderers/. */
export function registerExerciseRenderer(id: string, def: ExerciseRendererDef): void {
  renderers.set(id, def);
}

/** Resolve renderer theo type — thiếu thì throw loud. */
export function resolveExerciseRenderer(id: string): ExerciseRendererDef {
  const def = renderers.get(id);
  if (!def) throw new Error(`no exercise renderer for ${id}`);
  return def;
}

/** Danh sách type đã đăng ký — test coverage (24/24 batch 1 + batch 2). */
export function registeredExerciseRendererIds(): string[] {
  return [...renderers.keys()].sort();
}
