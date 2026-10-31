// 37/55. predicting-answers-by-sentence — port doltech
// PredictingAnswersBySentencePage (BlockItemPredictingAnswersBySentenceScript
// — ExerciseEditorText regular/16-24 black80 + AnswerSelection): script
// passage + option cards grid 1 cột (SHORT ≥744 2 cột) gap 12;
// choiceType SINGLE → replace, MULTIPLE → toggle (isVoiced mock no-op —
// speech infra pending, như multiple-choice batch 3).
//
// Value contract (HOI-9): ordered-ids — mảng optionKey đã chọn (SINGLE
// length ≤ 1; MULTIPLE theo thứ tự bấm).
import type { ExerciseRendererProps } from '../registry';
import type { PredictingAnswersBySentenceQuestion } from '../types';
import { asOrderedIds } from '../types';
import { colorsV2 } from '../../../dol-theme';
import {
  ExerciseCard,
  ExerciseHeading,
  OptionCard,
  OptionCardText,
  textRegular16,
  useExerciseStyles,
} from './shared';

export function PredictingAnswersBySentence({
  question,
  value,
  onChange,
  disabled,
}: ExerciseRendererProps) {
  useExerciseStyles();
  const q = question as PredictingAnswersBySentenceQuestion;
  const selectedIds = asOrderedIds(value);
  const multiple = q.choiceType === 'multiple';

  const toggle = (optionKey: string) => {
    if (disabled) return;
    if (multiple) {
      onChange(
        selectedIds.includes(optionKey)
          ? selectedIds.filter((key) => key !== optionKey)
          : [...selectedIds, optionKey],
      );
      return;
    }
    onChange([optionKey]); // SINGLE — replace
  };

  return (
    <ExerciseCard testId="predicting-answers-by-sentence-card">
      <ExerciseHeading title={q.title} hint={q.hint} />
      {/* BlockItemPredictingAnswersBySentenceScript — passage regular/16-24 black80 */}
      {q.script ? (
        <div data-testid="pas-script" className="passage-text" style={{ ...textRegular16, color: colorsV2.black80 }}>
          {q.script}
        </div>
      ) : null}
      {/* AnswerSelection — grid theo textType (desktop) */}
      <div
        className={`block-item-predicting-answers-by-sentence-answer selection ${q.textType ?? ''}`}
        data-testid="pas-grid"
        style={{
          display: 'grid',
          gridTemplateColumns: q.textType === 'short' ? 'repeat(2, minmax(0, 1fr))' : 'minmax(0, 1fr)',
          gap: 12,
        }}
      >
        {q.options.map((option, index) => (
          <OptionCard
            key={option.key}
            testId={`pas-option-${option.key}`}
            selected={selectedIds.includes(option.key)}
            fill
            disabled={disabled}
            onClick={() => toggle(option.key)}
          >
            <OptionCardText no={index + 1} text={option.value} audio={q.isVoiced} />
          </OptionCard>
        ))}
      </div>
    </ExerciseCard>
  );
}
