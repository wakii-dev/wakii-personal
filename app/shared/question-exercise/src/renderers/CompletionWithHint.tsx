// 53/55. completion-with-hint — port doltech CompletionWithHintPage
// (BlockItemAttachedQuestion + completionForm BLANK = ExerciseFieldLine
// Dropdown — mini dropdown CHỌN đáp án trong line (options từ answer.options)
// + BlockItemCompletionWithHintAnswerHint: pills "💡 Gợi ý" nền black5).
//
// Value contract (HOI-9): pairs-map — Record<blankKey, optionKey>.
import type { ExerciseRendererProps } from '../registry';
import type { CompletionWithHintQuestion } from '../types';
import { asPairsMap } from '../types';
import {
  AnswerHint,
  AttachedQuestionBlock,
  ExerciseCard,
  ExerciseHeading,
  FieldDropdown,
  WordFlowLine,
  useExerciseStyles,
} from './shared';

export function CompletionWithHint({ question, value, onChange, disabled }: ExerciseRendererProps) {
  useExerciseStyles();
  const q = question as CompletionWithHintQuestion;
  const answers = asPairsMap(value);

  const setAnswer = (blankKey: string, optionKey: string) => {
    const updated = { ...answers };
    if (optionKey === '') delete updated[blankKey];
    else updated[blankKey] = optionKey;
    onChange(updated);
  };

  return (
    <ExerciseCard testId="completion-with-hint-card">
      <ExerciseHeading title={q.title} hint={q.hint} />
      <AttachedQuestionBlock attached={q.attached} testId="cwh-attached" />
      {/* completionForm — BLANK = ExerciseFieldLineDropdown */}
      <div
        className="block-item-completion-with-hint-form"
        data-testid="cwh-form"
        style={{ lineHeight: '44px' }}
      >
        <WordFlowLine
          words={q.words}
          gap={6}
          testId="cwh-line"
          renderBlank={(word) => (
            <FieldDropdown
              testId={`cwh-blank-${word.key}`}
              options={q.options}
              value={answers[word.key]}
              placeholder="Chọn"
              disabled={disabled}
              onChange={(optionKey) => setAnswer(word.key, optionKey)}
            />
          )}
        />
      </div>
      {/* BlockItemCompletionWithHintAnswerHint — pills "💡 Gợi ý" */}
      <AnswerHint hint={q.answerHint} testId="cwh-answer-hint" />
    </ExerciseCard>
  );
}
