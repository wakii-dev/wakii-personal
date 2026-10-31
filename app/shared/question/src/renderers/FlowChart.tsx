// FLOWCHART_ANSWER(_V2) — variant S5 (text-blank) 1:1 doltech
// libs/modules/src/lib/student-do-test-questions/TestQuestionV2/FlowChartAnswerV2.tsx
// (+ V1 FlowChartAnswer.tsx cho payload phẳng): heading giữa (semi-bold 20/28)
// + các STEP card trắng (radius 16, min-height 80, padding 12px 16px, 460px
// ≥1024) trên nền neutral10 radius 12; blank input underline KHÔNG số câu
// (showQuestionNo=false) — số nằm ở cấu trúc STEP. Mũi tên giữa các bước port
// path SVG gốc custom-icon (Arrow / ArrowDown1 merge / ArrowDown2 split);
// branch đôi = 2 card cạnh nhau (doubleBranchIndex cùng giá trị —
// getSingleOrDoubleSentences). Value: TextBlankValue theo blankId.
import { useMediaQuery } from '@wakii/ui-kit';
import { colorsV2 } from '../../../dol-theme';

import type { QuestionRendererProps } from '../registry';
import type { TextBlankQuestion } from '../schema/semantics';
import { MOBILE_QUERY } from './QuestionRenderer';
import { QuestionCard, ensureStyles } from './shared';
import { renderEditorValue } from './slate-view';
import { BlankInput } from './TextBlank';
import {
  FlowArrowDown,
  FlowArrowMerge,
  FlowArrowRow,
  FlowArrowSplit,
  FlowStepCard,
  groupFlowSteps,
  parseFlowDoc,
} from './flow-steps';

export function FlowChart({ question, value, onChange, disabled }: QuestionRendererProps) {
  ensureStyles();
  const q = question as TextBlankQuestion;
  const mobile = useMediaQuery(MOBILE_QUERY);
  const answers = (Array.isArray(value) ? value : []).filter(
    (a) => a && typeof a === 'object',
  ) as TextBlankQuestion['userAnswers'];
  const byBlank = new Map(answers.map((a) => [a.blankId, a.userAnswer]));
  const noOf = new Map(q.blanks.map((b) => [b.id, b.no]));

  function emit(blankId: string, userAnswer: string) {
    const next = new Map(byBlank);
    next.set(blankId, userAnswer);
    onChange(
      q.blanks
        .filter((b) => next.has(b.id))
        .map((b) => ({ blankId: b.id, userAnswer: next.get(b.id) ?? '' })),
    );
  }

  const doc = parseFlowDoc(q.editorValue);
  const groups = groupFlowSteps(doc.steps);

  const renderedBlankIds = new Set<string>();
  const renderBlank = ({ blankId }: { blankId: string }) => {
    renderedBlankIds.add(blankId);
    return (
      <BlankInput
        no={noOf.get(blankId)}
        value={byBlank.get(blankId) ?? ''}
        disabled={disabled}
        showNo={false}
        onChange={(text) => emit(blankId, text)}
      />
    );
  };

  // Element tree xây TRƯỚC khi tính missingBlanks — renderBlank chạy lúc này,
  // đánh dấu blank đã có chỗ trong step (cùng pattern TextBlank `body`).
  const stepsContent = groups.map((group, gi) => {
    const prev = groups[gi - 1];
    const isDouble = group.length === 2 && group[0].doubleBranchIndex !== undefined;
    const stepTitle = (s: { title?: string }) => s.title || `STEP ${gi + 1}`;
    if (isDouble) {
      return (
        <div key={group[0].id}>
          {gi > 0 && prev?.length === 1 && (
            <FlowArrowRow>
              <FlowArrowSplit />
            </FlowArrowRow>
          )}
          {gi > 0 && prev?.length === 2 && (
            <div style={{ display: 'grid', gridTemplateColumns: mobile ? '1fr 1fr' : '435px 140px', justifyItems: 'center' }}>
              <FlowArrowRow>
                <FlowArrowDown />
              </FlowArrowRow>
              <FlowArrowRow>
                <FlowArrowDown />
              </FlowArrowRow>
            </div>
          )}
          {/* DoubleBranchWrapper — 1fr 1fr (≥1024: 354px 354px) */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '1fr 1fr',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 12,
            }}
          >
            {group.map((step) => (
              <FlowStepCard key={step.id} title={stepTitle(step)} maxWidth={354}>
                {renderEditorValue(step.children, renderBlank)}
              </FlowStepCard>
            ))}
          </div>
        </div>
      );
    }
    return group.map((step) => (
      <div key={step.id}>
        {gi > 0 && prev?.length === 2 && (
          <FlowArrowRow>
            <FlowArrowMerge />
          </FlowArrowRow>
        )}
        {gi > 0 && prev?.length === 1 && (
          <FlowArrowRow>
            <FlowArrowDown />
          </FlowArrowRow>
        )}
        <FlowStepCard title={stepTitle(step)} maxWidth={460}>
          {renderEditorValue(step.children, renderBlank)}
        </FlowStepCard>
      </div>
    ));
  });
  // blank không nằm trong step nào (AST thiếu) → list số dưới flow (như TextBlank)
  const missingBlanks = [...q.blanks].filter((b) => !renderedBlankIds.has(b.id)).sort((a, b) => a.no - b.no);

  return (
    <QuestionCard mobile={mobile} pad={false} testId="flow-chart-card">
      {/* Main — padding 4 mobile / 20 + radius 16 + border ≥1024 (doltech) */}
      <div
        className="dol-question flowchart-answer"
        style={{
          padding: mobile ? 4 : 20,
          borderRadius: mobile ? undefined : 16,
          borderWidth: mobile ? 0 : 1,
          borderStyle: 'solid',
          borderColor: colorsV2.neutral20,
          background: colorsV2.white100,
        }}
      >
        {/* ContentWrapper — padding 20 radius 12 nền neutral10 */}
        <div style={{ display: 'grid', gap: 16, padding: 20, borderRadius: 12, background: colorsV2.neutral10 }}>
          {doc.heading && (
            <span
              className="heading"
              style={{
                textAlign: 'center',
                fontSize: 20,
                lineHeight: '28px',
                fontWeight: 600,
                color: colorsV2.neutralPrimary,
                marginBottom: 16,
              }}
            >
              {doc.heading}
            </span>
          )}
          <div className="sentence-container">{stepsContent}</div>
          {missingBlanks.length > 0 && (
            <div style={{ display: 'grid', gap: 6, justifyItems: 'start' }}>
              {missingBlanks.map((b) => (
                <div key={b.id} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <BlankInput
                    no={b.no}
                    value={byBlank.get(b.id) ?? ''}
                    disabled={disabled}
                    onChange={(text) => emit(b.id, text)}
                  />
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </QuestionCard>
  );
}
