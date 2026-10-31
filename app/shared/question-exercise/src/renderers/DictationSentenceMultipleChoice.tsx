// 25/36. dictation-sentence-multiple-choice — port doltech
// DictationSentenceMultipleChoicePage (BlockItemDictationSentenceMultiple
// ChoiceAudio profile AVATAR — ExerciseAudioBubbleAvatar + AnswerSelection):
// bubble avatar 2 nút 40×40 (thường/chậm 0.75x) + option cards grid 1 cột
// gap 12 paddingTop 40, chọn 1 (setUserAnswers replace).
//
// Value contract (HOI-9): string — optionKey đã chọn.
import type { ExerciseRendererProps } from '../registry';
import type { DictationSentenceMultipleChoiceQuestion } from '../types';
import { asText } from '../types';
import {
  AudioBubbleAvatar,
  ExerciseCard,
  ExerciseHeading,
  OptionCard,
  OptionCardText,
  useExerciseStyles,
} from './shared';

export function DictationSentenceMultipleChoice({
  question,
  value,
  onChange,
  disabled,
}: ExerciseRendererProps) {
  useExerciseStyles();
  const q = question as DictationSentenceMultipleChoiceQuestion;
  const selected = asText(value);

  return (
    <ExerciseCard testId="dictation-sentence-mc-card">
      <ExerciseHeading title={q.title} hint={q.hint} />
      {/* BlockItemDictationSentenceMultipleChoiceAudio — profile AVATAR */}
      {q.audio ? (
        <AudioBubbleAvatar
          testId="dsmc-audio-bubble"
          audio={q.audio}
          avatar={q.avatar}
          disabled={disabled}
        />
      ) : null}
      {/* AnswerSelection — grid minmax(0,1fr) gap 12 paddingTop 40 */}
      <div
        className="block-item-dictation-sentence-multiple-choice-answer selection"
        data-testid="dsmc-grid"
        style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 12, paddingTop: 40 }}
      >
        {q.options.map((option, index) => (
          <OptionCard
            key={option.key}
            testId={`dsmc-option-${option.key}`}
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
