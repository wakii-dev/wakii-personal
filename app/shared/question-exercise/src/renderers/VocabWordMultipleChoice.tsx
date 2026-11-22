// 47/55. vocab-word-multiple-choice — port doltech VocabWordMultipleChoicePage
// (BlockItemVocabWordMultipleChoiceImage — ảnh max-height 200 radius 16 +
// AnswerSelection: grid minmax(320px, max-content) justify-content center gap
// 12, chọn 1 — setUserAnswers replace).
//
// Value contract (HOI-9): string — optionKey đã chọn.
import type { ExerciseRendererProps } from '../registry';
import type { VocabWordMultipleChoiceQuestion } from '../types';
import { asText } from '../types';
import { ExerciseCard, ExerciseHeading, OptionCard, OptionCardText, useExerciseStyles } from './shared';

export function VocabWordMultipleChoice({
  question,
  value,
  onChange,
  disabled,
}: ExerciseRendererProps) {
  useExerciseStyles();
  const q = question as VocabWordMultipleChoiceQuestion;
  const selectedKey = asText(value) || null;

  return (
    <ExerciseCard testId="vocab-word-multiple-choice-card">
      <ExerciseHeading title={q.title} hint={q.hint} />
      {/* BlockItemVocabWordMultipleChoiceImage — ảnh max-height 200 */}
      {q.image ? (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <img
            src={q.image.path}
            alt={q.image.name ?? ''}
            data-testid="vocab-word-multiple-choice-image"
            style={{ maxWidth: '100%', maxHeight: 200, objectFit: 'contain', borderRadius: 16 }}
          />
        </div>
      ) : null}
      {/* AnswerSelection — minmax(320px, max-content) center gap 12 */}
      <div
        className="block-item-vocab-word-multiple-choice-answer selection"
        data-testid="vwmc-grid"
        style={{
          display: 'grid',
          gridTemplateColumns: 'minmax(320px, max-content)',
          justifyContent: 'center',
          gap: 12,
        }}
      >
        {q.options.map((option, index) => (
          <OptionCard
            key={option.key}
            testId={`vwmc-option-${option.key}`}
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
