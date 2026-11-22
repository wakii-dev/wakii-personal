// 33/36. multiple-choice — port doltech MultipleChoicePage
// (BlockItemMultipleChoiceAnswer AnswerSelection theo answer.type):
//  - TEXT: SHORT → ≥744 2 cột / LONG → 1 cột, gap 12;
//  - AUDIO: ExerciseOptionAudioNumber (bấm option phát audio option đó —
//    mock glyph ▶ kèm chip số, playback pending);
//  - IMAGE: ExerciseOptionContentTextImage 2 cột (≥744 3 cột nếu ≠2 options).
// choiceType SINGLE → replace, MULTIPLE → toggle (isVoiced chỉ mock no-op —
// speech infra pending).
//
// Value contract (HOI-9): ordered-ids — mảng optionKey đã chọn (SINGLE luôn
// length ≤ 1; MULTIPLE theo thứ tự bấm — như dictation-connection-and-
// relationship batch 2).
import type { ExerciseRendererProps } from '../registry';
import type { MultipleChoiceQuestion } from '../types';
import { asOrderedIds } from '../types';
import {
  ExerciseCard,
  ExerciseHeading,
  OptionCard,
  OptionCardText,
  OptionTextImageContent,
  useExerciseStyles,
} from './shared';

export function MultipleChoice({ question, value, onChange, disabled }: ExerciseRendererProps) {
  useExerciseStyles();
  const q = question as MultipleChoiceQuestion;
  const selectedIds = asOrderedIds(value);
  const answerType = q.answerType ?? 'text';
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

  const columns =
    answerType === 'image'
      ? `repeat(${q.options.length !== 2 ? 3 : 2}, minmax(0, 1fr))`
      : answerType === 'audio'
        ? 'repeat(2, minmax(0, 1fr))'
        : q.textType === 'long'
          ? 'minmax(0, 1fr)'
          : 'repeat(2, minmax(0, 1fr))';

  return (
    <ExerciseCard testId="multiple-choice-card">
      <ExerciseHeading title={q.title} hint={q.hint} />
      {/* AnswerSelection — grid theo answer.type (desktop) */}
      <div
        className={`block-item-multiple-choice-answer selection ${answerType}`}
        data-testid="multiple-choice-grid"
        style={{ display: 'grid', gridTemplateColumns: columns, gap: 12 }}
      >
        {q.options.map((option, index) => {
          const isSelected = selectedIds.includes(option.key);
          if (answerType === 'image') {
            return (
              <OptionCard
                key={option.key}
                testId={`mc-option-${option.key}`}
                selected={isSelected}
                disabled={disabled}
                onClick={() => toggle(option.key)}
              >
                <OptionTextImageContent
                  image={option.image}
                  no={index + 1}
                  text={option.value}
                  selected={isSelected}
                  testId={`mc-option-content-${option.key}`}
                />
              </OptionCard>
            );
          }
          return (
            <OptionCard
              key={option.key}
              testId={`mc-option-${option.key}`}
              selected={isSelected}
              fill
              disabled={disabled}
              onClick={() => toggle(option.key)}
            >
              <OptionCardText
                no={index + 1}
                text={option.value}
                audio={answerType === 'audio'}
              />
            </OptionCard>
          );
        })}
      </div>
    </ExerciseCard>
  );
}
