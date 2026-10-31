// 16/24. vocab-illustrated-listening-text-area — port doltech
// VocabIllustratedListeningTextAreaPage (shared/ui ImageLargeWithAudio +
// BlockItemVocabIllustratedListeningTextAreaAnswer): ImageLargeWithAudio
// (AudioButtonMedium "Nghe audio" khi audioEnabled + img max-height 390
// radius 16) + TextInputBox 320×52 radius 16 placeholder "Nhập đáp án".
// (autoPlay countdown 2s + result correct/incorrect — branch engine.)
//
// Value contract (HOI-9): string — text đã nhập.
import type { ExerciseRendererProps } from '../registry';
import type { VocabIllustratedListeningTextAreaQuestion } from '../types';
import { asText } from '../types';
import {
  ExerciseCard,
  ExerciseHeading,
  ImageLargeWithAudio,
  TextInputBox,
  useExerciseStyles,
} from './shared';

export function VocabIllustratedListeningTextArea({ question, value, onChange, disabled }: ExerciseRendererProps) {
  useExerciseStyles();
  const q = question as VocabIllustratedListeningTextAreaQuestion;
  return (
    <ExerciseCard testId="vocab-illustrated-listening-text-area-card">
      <ExerciseHeading title={q.title} hint={q.hint} />
      <ImageLargeWithAudio
        testId="vil-image-audio"
        image={q.image}
        audio={q.audio}
        audioEnabled={q.audioEnabled ?? true}
      />
      <TextInputBox
        testId="vil-text-area"
        value={asText(value)}
        placeholder={q.placeholder ?? 'Nhập đáp án'}
        disabled={disabled}
        onChange={onChange}
      />
    </ExerciseCard>
  );
}
