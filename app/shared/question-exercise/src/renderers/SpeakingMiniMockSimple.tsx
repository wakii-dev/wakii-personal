// 11/12. speaking-mini-mock-simple — port doltech SpeakingMiniMockTestSimplePage
// (question-pages/SpeakingMiniMockTestSimplePage/components/BlockItemFreeSpeech
// FreeSpeechRecorder + BlockContentAnswerArea): đề bài nói + free-speech
// recorder. Cùng SPEECH INFRA PENDING như repeating — placeholder mic
// disabled (doltech ButtonDoSpeakingLargeRecorder branch disabled).
// Value contract speech-ref; chưa emit onChange tới khi recorder thật.
import type { SpeakingMiniMockSimpleQuestion } from '../types';
import type { ExerciseRendererProps } from '../registry';
import {
  ExerciseCard,
  ExerciseHeading,
  RecordButtonPlaceholder,
  useExerciseStyles,
} from './shared';
import { colorsV2 } from '../../../dol-theme';

export function SpeakingMiniMockSimple({ question }: ExerciseRendererProps) {
  useExerciseStyles();
  const q = question as SpeakingMiniMockSimpleQuestion;
  return (
    <ExerciseCard testId="speaking-mini-mock-simple-card">
      <ExerciseHeading title={q.title} hint={q.hint} />
      {q.prompt ? (
        <div
          data-testid="mini-mock-prompt"
          style={{
            padding: 16,
            borderRadius: 12,
            backgroundColor: colorsV2.neutral5,
            fontSize: 18,
            lineHeight: '28px',
            fontWeight: 500,
            color: colorsV2.neutral180,
          }}
        >
          {q.prompt}
        </div>
      ) : null}
      {/* TODO(HOI-9 speech): cắm useVoiceRecorder port — hiện placeholder */}
      <RecordButtonPlaceholder
        label="Chưa thể ghi âm"
        note="Tính năng nói tự do sẽ sớm có mặt"
        testId="mini-mock-recorder-placeholder"
      />
    </ExerciseCard>
  );
}
