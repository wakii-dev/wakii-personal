// 3/12. gap-fill — port doltech DictationGapFillPage
// (question-pages/DictationGapFillPage/components/BlockItemDictationGapFillAnswer/
// GapFillBlankPlugin): passage word-flow, blank = ExerciseFieldLineText inline
// (min-width 64 — GapFillBlankPluginItem input{min-width:64px}), kèm audio
// nghe (BlockItemDictationGapFillAudio).
//
// Value contract (HOI-9): pairs-map — Record<blankKey, answer>.
import type { GapFillQuestion } from '../types';
import { asPairsMap } from '../types';
import type { ExerciseRendererProps } from '../registry';
import {
  AudioPlayButton,
  ExerciseCard,
  ExerciseHeading,
  FieldLineInput,
  textMedium16,
  useExerciseStyles,
} from './shared';

export function GapFill({ question, value, onChange, disabled }: ExerciseRendererProps) {
  useExerciseStyles();
  const q = question as GapFillQuestion;
  const answers = asPairsMap(value);

  const setAnswer = (blankKey: string, next: string) => {
    const updated = { ...answers };
    if (next === '') delete updated[blankKey];
    else updated[blankKey] = next;
    onChange(updated);
  };

  return (
    <ExerciseCard testId="gap-fill-card">
      <ExerciseHeading title={q.title} hint={q.hint} />
      {q.audio ? (
        <AudioPlayButton url={q.audio.url} label="Phát audio bài nghe" size="heading" disabled={disabled} />
      ) : null}
      <div
        className="gap-fill-passage"
        style={{ display: 'flex', flexWrap: 'wrap', columnGap: 16, rowGap: 8, alignItems: 'center' }}
      >
        {q.words.map((word) => {
          if (word.type === 'PUNCTUATION') {
            return (
              <span key={word.key} style={textMedium16}>
                {word.value}
              </span>
            );
          }
          if (word.type === 'TEXT') {
            return (
              <span key={word.key} style={textMedium16}>
                {word.value}
              </span>
            );
          }
          return (
            <span key={word.key} style={{ display: 'inline-flex', alignItems: 'center' }}>
              <FieldLineInput
                testId={`gap-fill-blank-${word.key}`}
                value={answers[word.key] ?? ''}
                placeholder="…"
                disabled={disabled}
                onChange={(next) => setAnswer(word.key, next)}
              />
            </span>
          );
        })}
      </div>
    </ExerciseCard>
  );
}
