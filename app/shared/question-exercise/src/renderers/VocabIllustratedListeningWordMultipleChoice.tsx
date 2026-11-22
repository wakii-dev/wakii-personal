// 17/24. vocab-illustrated-listening-word-multiple-choice — port doltech
// VocabIllustratedListeningWordMultipleChoicePage (ImageLargeWithAudio +
// AnswerSelection): grid 2 cột `repeat(2, minmax(320px, max-content))` gap 12
// paddingTop 20 (rule ≥744 — responsive-first giữ cột desktop); option card
// ExerciseOptionLayout fill + ExerciseOptionContentTextNumber.
// doltech setUserAnswers REPLACE → chọn 1.
//
// Value contract (HOI-9): string — optionKey đã chọn.
import type { ExerciseRendererProps } from '../registry';
import type { VocabIllustratedListeningWordMultipleChoiceQuestion } from '../types';
import { asText } from '../types';
import {
  ExerciseCard,
  ExerciseHeading,
  ImageLargeWithAudio,
  OptionCard,
  OptionCardText,
  useExerciseStyles,
} from './shared';

export function VocabIllustratedListeningWordMultipleChoice({
  question,
  value,
  onChange,
  disabled,
}: ExerciseRendererProps) {
  useExerciseStyles();
  const q = question as VocabIllustratedListeningWordMultipleChoiceQuestion;
  const selected = asText(value);

  return (
    <ExerciseCard testId="vocab-illustrated-listening-word-multiple-choice-card">
      <ExerciseHeading title={q.title} hint={q.hint} />
      <ImageLargeWithAudio
        testId="vilwmc-image-audio"
        image={q.image}
        audio={q.audio}
        audioEnabled={q.audioEnabled ?? true}
      />
      {/* AnswerSelection — grid repeat(2, minmax(320px, max-content)) paddingTop 20 */}
      <div
        className="block-item-answer selection"
        data-testid="vilwmc-grid"
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(2, minmax(320px, max-content))',
          justifyContent: 'center',
          gap: 12,
          paddingTop: 20,
        }}
      >
        {q.options.map((option, index) => {
          const isSelected = selected === option.key;
          return (
            <OptionCard
              key={option.key}
              testId={`vilwmc-option-${option.key}`}
              selected={isSelected}
              fill
              disabled={disabled}
              onClick={() => onChange(option.key)}
            >
              <OptionCardText no={index + 1} text={option.value} />
            </OptionCard>
          );
        })}
      </div>
    </ExerciseCard>
  );
}
