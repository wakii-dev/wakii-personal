// ─────────────────────────────────────────────────────────────────────────────
// @wakii/question renderers — types dùng chung (S3a-T2)
//
// Value contract: `value`/`onChange` của từng renderer ĐÚNG shape `userAnswers`
// (hoặc `userSequence`/`userAudioRef`) của semantic trong ../schema/semantics.ts
// → payload renderer emit sẵn sàng cho prepareDataForSubmit mà không cần transform.
// ─────────────────────────────────────────────────────────────────────────────

import type {
  AnyQuestion,
  CategorizeQuestion,
  DragPairQuestion,
  OrderedListQuestion,
  RecordAudioQuestion,
  SelectIntoBlankQuestion,
  SelectPerStatementQuestion,
  TextBlankQuestion,
  ThreeWayQuestion,
} from '../schema/semantics';

/** Value S1/S2 — mảng option key (single-choice tối đa 1 phần tử). */
export type OptionKeyValue = string[];
/** Value S3 — 1 entry mỗi statement. */
export type ThreeWayValue = ThreeWayQuestion['userAnswers'];
/** Value S4 — 1 entry mỗi statement × option. */
export type SelectPerStatementValue = SelectPerStatementQuestion['userAnswers'];
/** Value S5 — 1 entry mỗi blank. */
export type TextBlankValue = TextBlankQuestion['userAnswers'];
/** Value S6 — blankId × optionKey. */
export type SelectIntoBlankValue = SelectIntoBlankQuestion['userAnswers'];
/** Value S7 — spotId × optionKey. */
export type DragPairValue = DragPairQuestion['userAnswers'];
/** Value S8 — userSequence. */
export type OrderedListValue = OrderedListQuestion['userSequence'];
/** Value S9 — userAudioRef (blob giữ ở máy; upload thật là việc của media-svc). */
export type RecordAudioValue = RecordAudioQuestion['userAudioRef'];
/** Value S10 — itemId × categoryId. */
export type CategorizeValue = CategorizeQuestion['userAssignments'];

export type {
  AnyQuestion,
  CategorizeQuestion,
  DragPairQuestion,
  OrderedListQuestion,
  RecordAudioQuestion,
  SelectIntoBlankQuestion,
  SelectPerStatementQuestion,
  TextBlankQuestion,
  ThreeWayQuestion,
};
