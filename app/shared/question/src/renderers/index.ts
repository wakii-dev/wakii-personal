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
export { THREE_WAY_PRESET_LABELS } from './ThreeWay';
export { BlankInput } from './TextBlank';
export { DragPair, DragPairMobile } from './DragPair';
export { formatSec, useQuestionRecorder } from './useQuestionRecorder';
export { asSlateNodes, astHasTable, blankIdOf, isBlankNode, renderEditorValue } from './slate-view';
export type { SlateNode } from './slate-view';
export {
  numberToABC,
  numberToRoman,
  KeyBadge,
  OptionContent,
  removeBy,
  upsertBy,
} from './shared';

registerAllRenderers();
