// 54/55. completion-without-hint — port doltech CompletionWithoutHintPage
// (BlockItemAttachedQuestion + completionForm BLANK = ExerciseFieldLineText
// min-width 64 + BlockItemCompletionWithoutHintAnswerHint pills "💡 Gợi ý"
// nền black5 — form giống completion-sentence-gap-fill nhưng KHÔNG passage
// bubble, CÓ attached).
//
// Value contract (HOI-9): pairs-map — Record<blankKey, answer>.
import type { ExerciseRendererProps } from '../registry';
import type { CompletionWithoutHintQuestion } from '../types';
import { asPairsMap } from '../types';
import {
  AnswerHint,
  AttachedQuestionBlock,
  ExerciseCard,
  ExerciseHeading,
  FieldLineInput,
  WordFlowLine,
  useExerciseStyles,
} from './shared';

export function CompletionWithoutHint({
  question,
  value,
  onChange,
  disabled,
}: ExerciseRendererProps) {
  useExerciseStyles();
  const q = question as CompletionWithoutHintQuestion;
  const answers = asPairsMap(value);

  const setAnswer = (blankKey: string, next: string) => {
    const updated = { ...answers };
    if (next === '') delete updated[blankKey];
    else updated[blankKey] = next;
    onChange(updated);
  };

  return (
    <ExerciseCard testId="completion-without-hint-card">
      <ExerciseHeading title={q.title} hint={q.hint} />
      <AttachedQuestionBlock attached={q.attached} testId="cwoh-attached" />
      {/* completionForm — BLANK = ExerciseFieldLineText min-width 64 */}
      <div
        className="block-item-completion-without-hint-form"
        data-testid="cwoh-form"
        style={{ lineHeight: '44px' }}
      >
        <WordFlowLine
          words={q.words}
          gap={6}
          testId="cwoh-line"
          renderBlank={(word) => (
            <FieldLineInput
              testId={`cwoh-blank-${word.key}`}
              value={answers[word.key] ?? ''}
              width={64}
              disabled={disabled}
              onChange={(next) => setAnswer(word.key, next)}
            />
          )}
        />
      </div>
      {/* BlockItemCompletionWithoutHintAnswerHint — pills "💡 Gợi ý" */}
      <AnswerHint hint={q.answerHint} testId="cwoh-answer-hint" />
    </ExerciseCard>
  );
}
