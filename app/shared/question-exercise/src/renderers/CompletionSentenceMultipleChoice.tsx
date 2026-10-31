// 51/55. completion-sentence-multiple-choice — port doltech
// CompletionSentenceMultipleChoicePage (Script: bubble avatar + ItemGapFill
// MultipleChoiceLine — words gap 8, BLANK hiển thị đáp án đã chọn qua
// ExerciseTextBlankText + AnswerSelection: grid minmax(0,1fr) gap 12
// paddingTop 40 — chọn 1 replace).
//
// Value contract (HOI-9): string — optionKey đã chọn.
import type { ExerciseRendererProps } from '../registry';
import type { CompletionSentenceMultipleChoiceQuestion } from '../types';
import { asText } from '../types';
import { colorsV2 } from '../../../dol-theme';
import {
  BlankAnswerText,
  BubbleAvatar,
  ExerciseCard,
  ExerciseHeading,
  OptionCard,
  OptionCardText,
  WordFlowLine,
  useExerciseStyles,
} from './shared';

export function CompletionSentenceMultipleChoice({
  question,
  value,
  onChange,
  disabled,
}: ExerciseRendererProps) {
  useExerciseStyles();
  const q = question as CompletionSentenceMultipleChoiceQuestion;
  const selectedKey = asText(value) || null;
  const selectedValue = q.options.find((option) => option.key === selectedKey)?.value;

  return (
    <ExerciseCard testId="completion-sentence-multiple-choice-card">
      <ExerciseHeading title={q.title} hint={q.hint} />
      {/* BlockItemCompletionSentenceMultipleChoiceScript — bubble + gapfill line */}
      <div style={{ display: 'flex', alignItems: 'flex-end', paddingBottom: 32 }} data-testid="csmc-script">
        <BubbleAvatar src={q.avatar?.path} side="left" />
        <div
          style={{
            backgroundColor: colorsV2.white100,
            border: `1px solid ${colorsV2.neutral40}`,
            borderRadius: 16,
          }}
        >
          <div style={{ padding: '16px 20px' }}>
            <WordFlowLine
              words={q.words}
              gap={8}
              testId="csmc-script-line"
              renderBlank={(word) => (
                <BlankAnswerText testId={`csmc-blank-${word.key}`} text={selectedValue} />
              )}
            />
          </div>
        </div>
      </div>
      {/* AnswerSelection — grid minmax(0,1fr) gap 12 paddingTop 40 */}
      <div
        className="block-item-completion-sentence-multiple-choice-answer selection"
        data-testid="csmc-grid"
        style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 12, paddingTop: 40 }}
      >
        {q.options.map((option, index) => (
          <OptionCard
            key={option.key}
            testId={`csmc-option-${option.key}`}
            selected={selectedKey === option.key}
            fill
            disabled={disabled}
            onClick={() => onChange(option.key)}
          >
            <OptionCardText no={index + 1} text={option.value} />
          </OptionCard>
        ))}
      </div>
    </ExerciseCard>
  );
}
