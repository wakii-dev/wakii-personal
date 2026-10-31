// 40/55. simplify-sentence — port doltech SimplifySentencePage
// (BlockItemSimplifySentenceAnswer): word flow wrap gap 8 padding 12 — bấm
// từ chọn (ExerciseWordButton selected) để rút gọn câu; PUNCT hiển thị text
// medium/18-24; setUserAnswers(key) toggle.
//
// Value contract (HOI-9): ordered-ids — các từ được chọn theo thứ tự bấm.
import type { ExerciseRendererProps } from '../registry';
import type { SimplifySentenceQuestion } from '../types';
import { asOrderedIds } from '../types';
import { colorsV2 } from '../../../dol-theme';
import { ExerciseCard, ExerciseHeading, WordButton, useExerciseStyles } from './shared';

export function SimplifySentence({ question, value, onChange, disabled }: ExerciseRendererProps) {
  useExerciseStyles();
  const q = question as SimplifySentenceQuestion;
  const selectedIds = asOrderedIds(value);

  const toggle = (wordKey: string) => {
    if (disabled) return;
    onChange(
      selectedIds.includes(wordKey)
        ? selectedIds.filter((key) => key !== wordKey)
        : [...selectedIds, wordKey],
    );
  };

  return (
    <ExerciseCard testId="simplify-sentence-card">
      <ExerciseHeading title={q.title} hint={q.hint} />
      {q.sentence ? (
        <div data-testid="simplify-sentence-original" style={{ fontSize: 16, lineHeight: '24px', fontWeight: 400, color: colorsV2.neutral120 }}>
          {q.sentence}
        </div>
      ) : null}
      {/* BlockItemSimplifySentenceAnswer — flex wrap gap 8, Text padding 12 */}
      <div
        className="block-item-simplify-sentence-answer"
        data-testid="simplify-sentence-flow"
        style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}
      >
        {q.words.map((word) => {
          if (word.type === 'PUNCTUATION') {
            // doltech ExerciseWordTypeEnum.PUNCTUATION — text medium/18-24 padding 12
            return (
              <span key={word.key} style={{ padding: 12, fontSize: 18, lineHeight: '24px', fontWeight: 500, color: colorsV2.neutral180 }}>
                {word.value}
              </span>
            );
          }
          return (
            <WordButton
              key={word.key}
              testId={`simplify-word-${word.key}`}
              text={word.value}
              selected={selectedIds.includes(word.key)}
              disabled={disabled}
              onClick={() => toggle(word.key)}
            />
          );
        })}
      </div>
    </ExerciseCard>
  );
}
