// 52/55. completion-with-given-letters — port doltech
// CompletionWithGivenLettersPage (BlockItemAttachedQuestion + completionForm
// BLANK = ExerciseFieldLineTextHint: revealed prefix (originalAnswer
// .slice(0, displayedChars)) + input min-width 40 kèm hint chữ cái —
// KHÔNG answerHint pills).
//
// Value contract (HOI-9): pairs-map — Record<blankKey, answer>.
import type { ExerciseRendererProps } from '../registry';
import type { CompletionWithGivenLettersQuestion } from '../types';
import { asPairsMap } from '../types';
import {
  AttachedQuestionBlock,
  ExerciseCard,
  ExerciseHeading,
  FieldLineInput,
  WordFlowLine,
  useExerciseStyles,
} from './shared';

export function CompletionWithGivenLetters({
  question,
  value,
  onChange,
  disabled,
}: ExerciseRendererProps) {
  useExerciseStyles();
  const q = question as CompletionWithGivenLettersQuestion;
  const answers = asPairsMap(value);
  const correctByBlank = new Map((q.correctAnswers ?? []).map((entry) => [entry.blankKey, entry]));

  const setAnswer = (blankKey: string, next: string) => {
    const updated = { ...answers };
    if (next === '') delete updated[blankKey];
    else updated[blankKey] = next;
    onChange(updated);
  };

  return (
    <ExerciseCard testId="completion-with-given-letters-card">
      <ExerciseHeading title={q.title} hint={q.hint} />
      <AttachedQuestionBlock attached={q.attached} testId="cwgl-attached" />
      {/* completionForm — BLANK = revealed prefix + input min-width 40 + hint */}
      <div
        className="block-item-completion-with-given-letters-form"
        data-testid="cwgl-form"
        style={{ lineHeight: '44px' }}
      >
        <WordFlowLine
          words={q.words}
          gap={6}
          testId="cwgl-line"
          renderBlank={(word) => {
            const correct = correctByBlank.get(word.key);
            const revealed = correct
              ? correct.originalAnswer.slice(0, correct.displayedChars ?? 0)
              : '';
            return (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 2 }}>
                {revealed ? (
                  <span data-testid={`cwgl-revealed-${word.key}`} style={{ fontSize: 18, lineHeight: '24px', fontWeight: 500 }}>
                    {revealed}
                  </span>
                ) : null}
                <FieldLineInput
                  testId={`cwgl-blank-${word.key}`}
                  value={answers[word.key] ?? ''}
                  width={40}
                  placeholder={correct?.hint}
                  disabled={disabled}
                  onChange={(next) => setAnswer(word.key, next)}
                />
              </span>
            );
          }}
        />
      </div>
    </ExerciseCard>
  );
}
