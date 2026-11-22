// ─────────────────────────────────────────────────────────────────────────────
// @wakii/question-editor — editor surface (S3a-T3 Step 4)
//
// Mirror của renderer surface (`question/src/registry.ts`) nhưng chiều NGƯỢC:
// renderer = student trả lời; editor = author soạn correctAnswer/options/
// statements. Contract: editor nhận question DRAFT (đã qua parseQuestion —
// host đảm bảo) + emit question MỚI hợp schema qua onChange — output LUÔN
// parse được (`isQuestionValid`), test editors khóa contract này.
// ─────────────────────────────────────────────────────────────────────────────

import type { ComponentType } from 'react';
import type { AnyQuestion } from '../../../question/src/schema/semantics';
import type { Market } from '../wizard-config';

export interface QuestionEditorProps {
  /** Question draft đã qua parseQuestion — shape theo semantic. */
  question: AnyQuestion;
  /** Emit question mới — PHẢI hợp QuestionUnionSchema (test editors khóa). */
  onChange: (next: AnyQuestion) => void;
  disabled?: boolean;
  /** Legacy MarketEnum — prop-set, không phải component tree (§3.9). */
  market?: Market;
}

export type EditorComponent = ComponentType<QuestionEditorProps>;

/** Định nghĩa 1 editor đã đăng ký. */
export interface EditorDef {
  /** Key component — trace/lazy-load, khớp file trong src/editors/. */
  componentKey: string;
  Component: EditorComponent;
  /** Mô tả ngắn — picker UI ("Chọn loại câu hỏi"). */
  description?: string;
}
