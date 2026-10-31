// 50/55. completion-sentence-gap-fill — port doltech
// CompletionSentenceGapFillPage (BlockItemCompletionSentenceGapFillPassage —
// bubble avatar trái + ItemPassageLine words gap 6 + Answer: container
// min-height 108 padding 14px 16px radius 16 viền 1px neutral20 (focus-within
// blue80 + ring blue10) với blank Slate = ExerciseFieldLineText min-width 64).
//
// Value contract (HOI-9): pairs-map — Record<blankKey, answer>.
import type { ExerciseRendererProps } from '../registry';
import type { CompletionSentenceGapFillQuestion } from '../types';
import { asPairsMap } from '../types';
import { colorsV2 } from '../../../dol-theme';
import {
  BubbleAvatar,
  ExerciseCard,
  ExerciseHeading,
  FieldLineInput,
  WordFlowLine,
  useExerciseStyles,
} from './shared';

export function CompletionSentenceGapFill({
  question,
  value,
  onChange,
  disabled,
}: ExerciseRendererProps) {
  useExerciseStyles();
  const q = question as CompletionSentenceGapFillQuestion;
  const answers = asPairsMap(value);

  const setAnswer = (blankKey: string, next: string) => {
    const updated = { ...answers };
    if (next === '') delete updated[blankKey];
    else updated[blankKey] = next;
    onChange(updated);
  };

  return (
    <ExerciseCard testId="completion-sentence-gap-fill-card">
      <ExerciseHeading title={q.title} hint={q.hint} />
      {/* BlockItemCompletionSentenceGapFillPassage — bubble avatar + words */}
      <div style={{ display: 'flex', alignItems: 'flex-end', paddingBottom: 32 }} data-testid="csgf-passage">
        <BubbleAvatar src={q.avatar?.path} side="left" />
        <div style={{ backgroundColor: colorsV2.white100, border: `1px solid ${colorsV2.neutral40}`, borderRadius: 16 }}>
          <div style={{ padding: '16px 20px' }}>
            <WordFlowLine words={q.words} gap={6} testId="csgf-passage-line" />
          </div>
        </div>
      </div>
      {/* BlockItemCompletionSentenceGapFillAnswer — min-height 108 radius 16 */}
      <div
        className="block-item-completion-sentence-gap-fill-answer"
        data-testid="csgf-answer"
        style={{
          minHeight: 108,
          padding: '14px 16px',
          backgroundColor: colorsV2.white100,
          border: `1px solid ${colorsV2.neutral20}`,
          borderRadius: 16,
          lineHeight: '44px',
        }}
      >
        <WordFlowLine
          words={q.script}
          gap={6}
          testId="csgf-script-line"
          renderBlank={(word) => (
            <FieldLineInput
              testId={`csgf-blank-${word.key}`}
              value={answers[word.key] ?? ''}
              width={64}
              disabled={disabled}
              onChange={(next) => setAnswer(word.key, next)}
            />
          )}
        />
      </div>
    </ExerciseCard>
  );
}
