// Đăng ký 17 renderer vào registry (src/registry.ts) — idempotent.
//
// scorerKind lấy TRỰC TIẾP từ SEMANTICS[id].scorerKind — không手-chấm kiểu,
// registry không thể lệch schema. Variant id (table-completion / diagram-label
// + 5 variant port đợt 2 từ doltech modules student-do-test-questions) mirror
// scorerKind của semantic gốc — cùng cách chấm.
import { registerRenderer } from '../registry';
import { SEMANTICS } from '../schema/semantics';

import { Categorize } from './Categorize';
import { DiagramLabel } from './DiagramLabel';
import { DragInGapFill } from './DragInGapFill';
import { DragOut } from './DragOut';
import { DragPair, DragPairMobile } from './DragPair';
import { FlowChart } from './FlowChart';
import { FlowChartDragDrop } from './FlowChartDragDrop';
import { Matching } from './Matching';
import { MatchingDragDrop } from './MatchingDragDrop';
import { MultiChoice } from './MultiChoice';
import { OrderedList } from './OrderedList';
import { RecordAudio } from './RecordAudio';
import { SelectIntoBlank } from './SelectIntoBlank';
import { SingleChoice } from './SingleChoice';
import { TableCompletion } from './TableCompletion';
import { TextBlank } from './TextBlank';
import { ThreeWay } from './ThreeWay';

let registered = false;

/** Cắm 17 renderer (10 semantics + 7 variant) — gọi nhiều lần an toàn. */
export function registerAllRenderers(): void {
  if (registered) return;
  registerRenderer('single-choice', {
    componentKey: 'SingleChoice',
    scorerKind: SEMANTICS['single-choice'].scorerKind,
    Component: SingleChoice,
  });
  registerRenderer('multi-choice', {
    componentKey: 'MultiChoice',
    scorerKind: SEMANTICS['multi-choice'].scorerKind,
    Component: MultiChoice,
  });
  registerRenderer('three-way', {
    componentKey: 'ThreeWay',
    scorerKind: SEMANTICS['three-way'].scorerKind,
    Component: ThreeWay,
  });
  registerRenderer('select-per-statement', {
    componentKey: 'Matching',
    scorerKind: SEMANTICS['select-per-statement'].scorerKind,
    Component: Matching,
  });
  registerRenderer('text-blank', {
    componentKey: 'TextBlank',
    scorerKind: SEMANTICS['text-blank'].scorerKind,
    Component: TextBlank,
  });
  registerRenderer('select-into-blank', {
    componentKey: 'SelectIntoBlank',
    scorerKind: SEMANTICS['select-into-blank'].scorerKind,
    Component: SelectIntoBlank,
  });
  registerRenderer('drag-pair', {
    componentKey: 'DragPair',
    scorerKind: SEMANTICS['drag-pair'].scorerKind,
    Component: DragPair,
    // DUY NHẤT đăng ký mobileVariant — legacy mobile khác interaction thật
    // (drag→tap-select, DoTestDragIn/OutAnswerMobileV2) — policy S3a-T2 Step 3.
    MobileComponent: DragPairMobile,
  });
  registerRenderer('ordered-list', {
    componentKey: 'OrderedList',
    scorerKind: SEMANTICS['ordered-list'].scorerKind,
    Component: OrderedList,
  });
  registerRenderer('record-audio', {
    componentKey: 'RecordAudio',
    scorerKind: SEMANTICS['record-audio'].scorerKind,
    Component: RecordAudio,
  });
  registerRenderer('categorize', {
    componentKey: 'Categorize',
    scorerKind: SEMANTICS['categorize'].scorerKind,
    Component: Categorize,
  });
  // 2 variant S5 — presentation của text-blank, cùng scorerKind
  registerRenderer('table-completion', {
    componentKey: 'TableCompletion',
    scorerKind: SEMANTICS['text-blank'].scorerKind,
    Component: TableCompletion,
  });
  registerRenderer('diagram-label', {
    componentKey: 'DiagramLabel',
    scorerKind: SEMANTICS['text-blank'].scorerKind,
    Component: DiagramLabel,
  });
  // ── 5 variant port doltech modules (student-do-test-questions) ────────────
  // MatchingDragDropAnswerV2 — S4 rows + answer box + bank grid
  registerRenderer('matching-drag-drop', {
    componentKey: 'MatchingDragDrop',
    scorerKind: SEMANTICS['select-per-statement'].scorerKind,
    Component: MatchingDragDrop,
  });
  // DragOutAnswerV2 — S4 bảng lựa chọn rows × option letters
  registerRenderer('drag-out', {
    componentKey: 'DragOut',
    scorerKind: SEMANTICS['select-per-statement'].scorerKind,
    Component: DragOut,
  });
  // FlowChartAnswerV2 — S5 STEP cards + arrows, blank typed
  registerRenderer('flow-chart', {
    componentKey: 'FlowChart',
    scorerKind: SEMANTICS['text-blank'].scorerKind,
    Component: FlowChart,
  });
  // FlowChartDragDropAnswerV2 — S6 STEP cards + DropBlankDash pill + bank
  registerRenderer('flow-chart-drag-drop', {
    componentKey: 'FlowChartDragDrop',
    scorerKind: SEMANTICS['select-into-blank'].scorerKind,
    Component: FlowChartDragDrop,
  });
  // DragInGapFillAnswerV2 — S5 ảnh + marker số blue + typed ANSWERS
  registerRenderer('drag-in-gap-fill', {
    componentKey: 'DragInGapFill',
    scorerKind: SEMANTICS['text-blank'].scorerKind,
    Component: DragInGapFill,
  });
  registered = true;
}
