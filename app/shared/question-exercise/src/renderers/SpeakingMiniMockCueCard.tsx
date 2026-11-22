// 21/24. speaking-mini-mock-cue-card — port doltech
// SpeakingMiniMockTestCueCardPage (BlockContentAnswerArea): grid ≥744
// `minmax(0,360px) minmax(auto,320px)` areas recorder|cue-card / hint|hint
// (column-gap 40, row-gap 12); recorder = BlockItemFreeSpeech (max-width 360,
// padding 12px 0 20px: FreeSpeechAvatar + ButtonDoSpeakingLargeRecorder
// height 72 radius 12) + CuecardContainer + hint (FreeSpeechTestHintForFree
// Speech). Container min-height 360 padding 0 0 32.
//
// SPEECH INFRA PENDING (như speaking-mini-mock-simple batch 1): recorder
// PLACEHOLDER disabled, KHÔNG emit onChange.
// Value contract (HOI-9): speech-ref.
import type { ExerciseRendererProps } from '../registry';
import type { SpeakingMiniMockCueCardQuestion } from '../types';
import {
  BubbleAvatar,
  CueCard,
  ExerciseCard,
  ExerciseHeading,
  HintSuggestion,
  RecordButtonPlaceholder,
  useExerciseStyles,
} from './shared';

export function SpeakingMiniMockCueCard({ question }: ExerciseRendererProps) {
  useExerciseStyles();
  const q = question as SpeakingMiniMockCueCardQuestion;
  return (
    <ExerciseCard testId="speaking-mini-mock-cue-card-card">
      <ExerciseHeading title={q.title} hint={q.hint} />
      {/* BlockContentAnswerArea — grid areas recorder|cue-card + hint full */}
      <div
        className="block-content-answer-area hint-enabled"
        data-testid="mini-mock-cue-card-area"
        style={{
          display: 'grid',
          gridTemplateColumns: 'minmax(0, 360px) minmax(auto, 320px)',
          gridTemplateAreas: "'answer-recorder answer-cue-card' 'answer-hint answer-hint'",
          columnGap: 40,
          rowGap: 12,
          minHeight: 360,
          paddingBottom: 32,
        }}
      >
        {/* ItemRecorder → BlockItemFreeSpeech */}
        <div
          className="answer-recorder"
          style={{ gridArea: 'answer-recorder', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}
        >
          <div
            className="block-item-free-speech"
            style={{ width: '100%', maxWidth: 360, padding: '12px 0 20px', display: 'grid', gap: 8, justifyItems: 'center' }}
          >
            <BubbleAvatar src={q.avatar?.path} alt="speaker" side="right" />
            {/* ButtonDoSpeakingLargeRecorder — height 72 radius 12 */}
            {/* TODO(HOI-9 speech): cắm useVoiceRecorder port — hiện placeholder */}
            <RecordButtonPlaceholder
              variant="do-speaking"
              note="Tính năng nói tự do sẽ sớm có mặt"
              testId="mini-mock-cue-card-recorder-placeholder"
            />
          </div>
        </div>
        {/* ItemCueCard → CueCard */}
        <div
          className="answer-cue-card"
          style={{ gridArea: 'answer-cue-card', display: 'flex', flexDirection: 'column', alignItems: 'center' }}
        >
          <CueCard title="Thông tin (Cuecard)" text={q.cueCard} testId="mini-mock-cue-card" />
        </div>
        {/* ItemHint → FreeSpeechTestHintForFreeSpeech */}
        <div className="answer-hint" style={{ gridArea: 'answer-hint' }}>
          <HintSuggestion text={q.recommendAnswer} testId="mini-mock-cue-card-hint" />
        </div>
      </div>
    </ExerciseCard>
  );
}
