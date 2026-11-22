// 26/36. dictation-word-multiple-choice — port doltech
// DictationWordMultipleChoicePage (BlockItemDictationWordMultipleChoiceAudio —
// AudioButtonBlueStyleAnimateWithoutStore 92px + AnswerSelection): audio tròn
// 92 center + option cards grid `minmax(0,1fr)` gap 12 (≥744 2 cột —
// responsive-first giữ desktop), chọn 1 (setUserAnswers replace).
//
// Value contract (HOI-9): string — optionKey đã chọn.
import type { ExerciseRendererProps } from '../registry';
import type { DictationWordMultipleChoiceQuestion } from '../types';
import { asText } from '../types';
import {
  AudioButtonBlue,
  ExerciseCard,
  ExerciseHeading,
  OptionCard,
  OptionCardText,
  useExerciseStyles,
} from './shared';

export function DictationWordMultipleChoice({
  question,
  value,
  onChange,
  disabled,
}: ExerciseRendererProps) {
  useExerciseStyles();
  const q = question as DictationWordMultipleChoiceQuestion;
  const selected = asText(value);

  return (
    <ExerciseCard testId="dictation-word-mc-card">
      <ExerciseHeading title={q.title} hint={q.hint} />
      {/* BlockItemDictationWordMultipleChoiceAudio — AudioButtonBlue 92 center */}
      {q.audio ? (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <AudioButtonBlue size="92px" url={q.audio.url} label="Phát audio" />
        </div>
      ) : null}
      {/* AnswerSelection — grid minmax(0,1fr) gap 12 (desktop 2 cột) */}
      <div
        className="block-item-dictation-word-multiple-choice-answer selection"
        data-testid="dwmc-grid"
        style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 12 }}
      >
        {q.options.map((option, index) => (
          <OptionCard
            key={option.key}
            testId={`dwmc-option-${option.key}`}
            selected={selected === option.key}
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
