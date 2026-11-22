// 29/36. dictation-with-text-area — port doltech DictationWithTextAreaPage
// (BlockItemDictationWithTextAreaAudio profile AVATAR — ExerciseAudioBubble
// Avatar + BlockItemDictationWithTextAreaAnswer — WritingTextContent: ô nhập
// min-height 164 padding 20px 24px radius 12 viền 1px gray40, textarea 500/
// 16-24 rows 5 placeholder "Nhập câu viết lại bằng tiếng Anh").
//
// Value contract (HOI-9): string — text đã nhập.
import type { ExerciseRendererProps } from '../registry';
import type { DictationWithTextAreaQuestion } from '../types';
import { asText } from '../types';
import { AudioBubbleAvatar, ExerciseCard, ExerciseHeading, WritingTextArea, useExerciseStyles } from './shared';

export function DictationWithTextArea({
  question,
  value,
  onChange,
  disabled,
}: ExerciseRendererProps) {
  useExerciseStyles();
  const q = question as DictationWithTextAreaQuestion;
  const text = asText(value);

  return (
    <ExerciseCard testId="dictation-with-text-area-card">
      <ExerciseHeading title={q.title} hint={q.hint} />
      {/* BlockItemDictationWithTextAreaAudio — profile AVATAR */}
      {q.audio ? (
        <AudioBubbleAvatar testId="dwta-audio-bubble" audio={q.audio} avatar={q.avatar} disabled={disabled} />
      ) : null}
      {/* BlockItemDictationWithTextAreaAnswer — WritingTextContent */}
      <WritingTextArea
        testId="dwta-writing-text-area"
        value={text}
        placeholder={q.placeholder}
        disabled={disabled}
        onChange={onChange}
      />
    </ExerciseCard>
  );
}
