// QuestionRenderer — HOST thay toàn bộ chuỗi switch legacy (S3a-T2 Step 1):
// question → pickRendererId → resolveRenderer (LOUD khi thiếu, khác legacy
// silent-default fallthrough) → render Component (mobileVariant nếu hợp lệ).
import { useMediaQuery } from '@wakii/ui-kit';

import { resolveRenderer, type QuestionRendererProps } from '../registry';
import type { AnyQuestion } from '../schema/semantics';
import { astHasTable } from './slate-view';
import { registerAllRenderers } from './registerAll';

/** Breakpoint mobile — khớp convention ui-kit (useMediaQuery). */
export const MOBILE_QUERY = '(max-width: 768px)';

/**
 * Legacy type → variant renderer có UI riêng trong doltech modules
 * (student-do-test-questions/TestQuestionV2). Chỉ áp dụng khi semantic khớp
 * (legacy adapter chọn semantic khác → fallthrough logic generic, không loud).
 */
const TYPE_VARIANTS: Record<string, { rendererId: string; semantics: string[] }> = {
  // MatchingDragDropAnswerV2 — statement rows + answer box + bank grid (S4)
  MATCHING_DRAG_DROP: { rendererId: 'matching-drag-drop', semantics: ['select-per-statement'] },
  MATCHING_DRAG_DROP_V2: { rendererId: 'matching-drag-drop', semantics: ['select-per-statement'] },
  // DragOutAnswerV2 — bảng lựa chọn rows × option letters (S4)
  DRAG_OUT: { rendererId: 'drag-out', semantics: ['select-per-statement'] },
  DRAG_OUT_V2: { rendererId: 'drag-out', semantics: ['select-per-statement'] },
  // FlowChartAnswerV2 — STEP cards + arrows, blank typed (S5)
  FLOWCHART_ANSWER: { rendererId: 'flow-chart', semantics: ['text-blank'] },
  FLOWCHART_ANSWER_V2: { rendererId: 'flow-chart', semantics: ['text-blank'] },
  FLOW_CHART_GAP_FILL_V2: { rendererId: 'flow-chart', semantics: ['text-blank'] },
  // FlowChartDragDropAnswerV2 — STEP cards + DropBlankDash pill + bank (S6)
  FLOW_CHART_DRAG_DROP_V2: { rendererId: 'flow-chart-drag-drop', semantics: ['select-into-blank'] },
  // DragInGapFillAnswerV2 — ảnh + marker số blue + typed ANSWERS (S5; doltech
  // store userAnswers là string[] → S5 typed, không phải S7)
  DRAG_IN_GAP_FILL: { rendererId: 'drag-in-gap-fill', semantics: ['text-blank'] },
  DRAG_IN_GAP_FILL_V2: { rendererId: 'drag-in-gap-fill', semantics: ['text-blank'] },
  // FlowChartComplexAnswer = DiagramLabelCompletionAnswer + margin (alias, §21.2)
  FLOW_CHART_COMPLEX: { rendererId: 'diagram-label', semantics: ['text-blank'] },
  FLOW_CHART_COMPLEX_V2: { rendererId: 'diagram-label', semantics: ['text-blank'] },
};

/**
 * Chọn rendererId cho 1 question đã parse:
 * - legacy type có variant UI riêng (TYPE_VARIANTS) → variant id;
 * - text-blank có blank định vị (x+y) → `diagram-label`;
 * - text-blank có bảng trong AST → `table-completion`;
 * - mặc định = `SEMANTICS[semantic].rendererId` (= semantic id, T1).
 */
export function pickRendererId(question: AnyQuestion): string {
  const variant = TYPE_VARIANTS[question.type];
  if (variant && variant.semantics.includes(question.semantic)) {
    return variant.rendererId;
  }
  if (question.semantic === 'text-blank') {
    if (question.blanks.some((b) => typeof b.x === 'number' && typeof b.y === 'number')) {
      return 'diagram-label';
    }
    if (astHasTable(question.editorValue)) return 'table-completion';
  }
  return question.semantic;
}

/** Props host — mở rộng QuestionRendererProps với override mobile. */
export interface QuestionHostProps extends QuestionRendererProps {
  /** Ép dùng MobileComponent (parity harness / host tự detect thiết bị). */
  forceMobile?: boolean;
}

export function QuestionRenderer(props: QuestionHostProps) {
  const { question, forceMobile } = props;
  registerAllRenderers(); // idempotent — host tự đảm bảo registry đầy trước resolve
  const rendererId = pickRendererId(question);
  const def = resolveRenderer(rendererId); // loud-fail — KHÔNG silent default
  const preferMobile = useMediaQuery(MOBILE_QUERY);
  const Component =
    def.MobileComponent && (forceMobile || preferMobile) ? def.MobileComponent : def.Component;
  if (!Component) {
    // Surface có nhưng component chưa cắm — chỉ xảy ra với registry schema-only
    throw new Error(`renderer ${rendererId} chưa cắm Component`);
  }
  return (
    <Component
      question={question}
      value={props.value}
      onChange={props.onChange}
      disabled={props.disabled}
    />
  );
}
