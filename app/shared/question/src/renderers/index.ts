// @wakii/question renderers — barrel (export map "@wakii/fe-shared/question/renderers").
// Import barrel = tự đăng ký 12 renderer (side-effect cố ý, idempotent —
// QuestionRenderer host cũng tự gọi). Schema-only consumer qua
// "@wakii/fe-shared/question" KHÔNG bị kéo React.
import { registerAllRenderers } from './registerAll';

export { registerAllRenderers } from './registerAll';
export { QuestionRenderer, pickRendererId, MOBILE_QUERY } from './QuestionRenderer';
export type { QuestionHostProps } from './QuestionRenderer';
export type {
  CategorizeValue,
  DragPairValue,
  OptionKeyValue,
  OrderedListValue,
  RecordAudioValue,
  SelectIntoBlankValue,
  SelectPerStatementValue,
  TextBlankValue,
  ThreeWayValue,
} from './types';
export { matchingVariantOf, optionBadgeLabel } from './Matching';
export type { MatchingVariant } from './Matching';
export { MatchingDragDrop } from './MatchingDragDrop';
export { DragOut } from './DragOut';
export { FlowChart } from './FlowChart';
export { FlowChartDragDrop } from './FlowChartDragDrop';
export { DragInGapFill } from './DragInGapFill';
export {
  FlowArrowDown,
  FlowArrowMerge,
  FlowArrowRow,
  FlowArrowSplit,
  FlowStepCard,
  groupFlowSteps,
  parseFlowDoc,
} from './flow-steps';
export type { FlowDoc, FlowStep } from './flow-steps';
export { THREE_WAY_PRESET_LABELS, TRIO_ORDER } from './ThreeWay';
export { BlankInput } from './TextBlank';
export { DragPair, DragPairMobile } from './DragPair';
export { formatMMSS } from './RecordAudio';
export { formatSec, useQuestionRecorder } from './useQuestionRecorder';
export { asSlateNodes, astHasTable, blankIdOf, isBlankNode, renderEditorValue } from './slate-view';
export type { SlateNode } from './slate-view';
export {
  // primitives doltech-port (S3a-T2b parity) — sắp chữ cái
  AnswerNode,
  BankChipStyle,
  CircleCheckbox,
  CircleRadio,
  DragGlyph,
  OptionContent,
  OptionRow,
  OptionSelectItem,
  Q,
  QUESTION_STYLES_CSS,
  QUESTION_STYLES_ID,
  QuestionCard,
  QuestionNo,
  ensureStyles,
  numberToABC,
  numberToRoman,
} from './shared';

registerAllRenderers();
