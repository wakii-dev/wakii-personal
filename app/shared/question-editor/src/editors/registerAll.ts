// registerAll — cắm editors vào registry (idempotent, mirror renderers T2).
// Keys:
//   semantic            — mặc định cho semantic ('text-blank', 'select-into-blank',
//                         'select-per-statement', …);
//   'text-blank:spots'  — variant legacy-map (diagram/flow spots);
//   'legacy:<ENUM>'     — rule chuyên biệt theo legacy type. FLOW_CHART_COMPLEX
//                         (+ V2 aliases) → editor V2 riêng (legacy stuck V1 —
//                         brief S3a-T3 Step 4; decision docs/adr/0019 kèm).
import { registerEditor } from './registry';
import { CompletionWithHintEditor } from './CompletionWithHintEditor';
import { FlowChartComplexEditor } from './FlowChartComplexEditor';
import { MatchingEditor } from './MatchingEditor';
import { OptionsAnswerEditor } from './OptionsAnswerEditor';

const FLOW_CHART_LEGACY_KEYS = [
  'legacy:QuestionTypeEnum.FLOW_CHART_COMPLEX',
  'legacy:QuestionTypeV2Enum.FLOW_CHART_COMPLEX',
  'legacy:QuestionTypeV2Enum.FLOW_CHART_COMPLEX_V2',
  'legacy:QuestionTypeV2Enum.FLOW_CHART_GAP_FILL_V2',
];

let registered = false;

export function registerAllEditors(): void {
  if (registered) return;
  registerEditor('text-blank', {
    componentKey: 'CompletionWithHintEditor',
    Component: CompletionWithHintEditor,
    description: 'Completion điền đáp án (có gợi ý) — CompletionAdvanceEditor port',
  });
  registerEditor('select-into-blank', {
    componentKey: 'CompletionWithHintEditor',
    Component: CompletionWithHintEditor,
    description: 'Option bank vào chỗ trống — NOTE_COMPLETION_WITH_HINT',
  });
  registerEditor('text-blank:spots', {
    componentKey: 'FlowChartComplexEditor',
    Component: FlowChartComplexEditor,
    description: 'Flow/diagram theo node — V2 (legacy stuck V1)',
  });
  registerEditor('select-per-statement', {
    componentKey: 'MatchingEditor',
    Component: MatchingEditor,
    description: 'Matching family — N câu × option list (1 form thay 4 near-dupe)',
  });
  // choice family + record-audio — 1 form dùng chung (thay N near-dupe legacy)
  registerEditor('single-choice', {
    componentKey: 'OptionsAnswerEditor',
    Component: OptionsAnswerEditor,
    description: 'Choice dùng chung — options + correct (radio)',
  });
  registerEditor('multi-choice', {
    componentKey: 'OptionsAnswerEditor',
    Component: OptionsAnswerEditor,
    description: 'Choice dùng chung — options + correct (checkbox)',
  });
  registerEditor('three-way', {
    componentKey: 'OptionsAnswerEditor',
    Component: OptionsAnswerEditor,
    description: 'Three-way — statements × true/false/not-given',
  });
  registerEditor('record-audio', {
    componentKey: 'OptionsAnswerEditor',
    Component: OptionsAnswerEditor,
    description: 'Record-audio — prompt + giới hạn thời lượng (chấm AI server)',
  });
  for (const key of FLOW_CHART_LEGACY_KEYS) {
    registerEditor(key, {
      componentKey: 'FlowChartComplexEditor',
      Component: FlowChartComplexEditor,
      description: 'FLOW_CHART_COMPLEX — editor V2 (legacy V1 retire)',
    });
  }
  registered = true;
}
