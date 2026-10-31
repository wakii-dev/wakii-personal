// 10/12. repeating — port doltech RepeatingPage
// (question-pages/RepeatingPage/components/BlockSectionRepeatingContent
// BlockItemRepeatingSpeech [script] + BlockItemRepeatingRecorder).
//
// SPEECH INFRA PENDING (HOI-9): doltech dùng useScriptedPCMSimple (WS
// streaming speech-to-text + PCM cache + upload) — wakii chưa có infra này
// nên recorder là PLACEHOLDER disabled (RecordButtonPlaceholder — đúng branch
// recordDisabled của ui/ButtonRecordButton: nền neutral10, không viền, chữ
// "Chưa thể ghi âm"). Renderer KHÔNG emit onChange cho tới khi recorder thật
// được cắm (value contract speech-ref: string | null).
import type { RepeatingQuestion } from '../types';
import type { ExerciseRendererProps } from '../registry';
import {
  AudioPlayButton,
  ExerciseCard,
  ExerciseHeading,
  RecordButtonPlaceholder,
  useExerciseStyles,
} from './shared';
import { colorsV2 } from '../../../dol-theme';

export function Repeating({ question }: ExerciseRendererProps) {
  useExerciseStyles();
  const q = question as RepeatingQuestion;
  return (
    <ExerciseCard testId="repeating-card">
      <ExerciseHeading title={q.title} hint={q.hint} />
      {/* BlockItemRepeatingSpeech — script cần nói lại */}
      <div
        data-testid="repeating-script"
        style={{
          padding: 16,
          borderRadius: 12,
          backgroundColor: colorsV2.neutral5,
          fontSize: 18,
          lineHeight: '28px',
          fontWeight: 500,
          color: colorsV2.neutral180,
          textAlign: 'center',
        }}
      >
        {q.script}
      </div>
      {q.audio ? <AudioPlayButton url={q.audio.url} label="Phát audio mẫu" size="heading" /> : null}
      {/* TODO(HOI-9 speech): cắm useScriptedPCMSimple port — hiện placeholder */}
      <RecordButtonPlaceholder testId="repeating-recorder-placeholder" />
    </ExerciseCard>
  );
}
