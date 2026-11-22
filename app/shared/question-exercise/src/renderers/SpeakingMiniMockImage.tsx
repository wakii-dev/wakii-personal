// 22/24. speaking-mini-mock-image — port doltech SpeakingMiniMockTestImagePage
// (SpeakingMiniMockTestImageContentAnswerAreaLayout + ImageWrapper):
// container trắng padding 20px 16px (32px 20px ≥744); layout grid ≥744
// `480px minmax(0,1fr)` areas image (span 2 hàng) | title / answer,
// column-gap 68 row-gap 20, max-width 920; ảnh trong khung ImageWrapper
// (max-width 500, padding 8, radius 24, viền DASHED borderColorNeutralDeep,
// shadow neutralShadowToBot5, img radius 16); cột phải: Heading (section-
// title) + BlockItemFreeSpeech (ButtonDoSpeakingLargeRecorder height 72
// radius 12) + hint (FreeSpeechTestHintForFreeSpeech, .item-recommend).
//
// SPEECH INFRA PENDING (như speaking-mini-mock-simple batch 1): recorder
// PLACEHOLDER disabled, KHÔNG emit onChange.
// Value contract (HOI-9): speech-ref.
import type { ExerciseRendererProps } from '../registry';
import type { SpeakingMiniMockImageQuestion } from '../types';
import {
  BubbleAvatar,
  ExerciseCard,
  ExerciseHeading,
  HintSuggestion,
  RecordButtonPlaceholder,
  useExerciseStyles,
} from './shared';
import { colorsV2, shadows } from '../../../dol-theme';

export function SpeakingMiniMockImage({ question }: ExerciseRendererProps) {
  useExerciseStyles();
  const q = question as SpeakingMiniMockImageQuestion;
  return (
    <ExerciseCard testId="speaking-mini-mock-image-card">
      {/* AnswerAreaLayout Container — nền trắng padding 32px 20px */}
      <div
        className="speaking-mini-mock-test-image-content-answer-area-layout"
        data-testid="mini-mock-image-area"
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          padding: '32px 20px',
          backgroundColor: colorsV2.white100,
        }}
      >
        {/* Layout ≥744 — 480px | 1fr, areas image | title / answer */}
        <div
          className="content-layout hint-enabled"
          style={{
            display: 'grid',
            gridTemplateColumns: '480px minmax(0, 1fr)',
            gridTemplateRows: 'auto minmax(0, 1fr)',
            gridTemplateAreas:
              "'section-image section-title' 'section-image section-answer'",
            columnGap: 68,
            rowGap: 20,
            maxWidth: 920,
            width: '100%',
          }}
        >
          {/* SectionImage → ImageWrapper */}
          <div className="section-image" style={{ gridArea: 'section-image', display: 'flex', justifyContent: 'center' }}>
            <div
              className="image-wrapper"
              data-testid="mini-mock-image-wrapper"
              style={{
                maxWidth: 500,
                padding: 8,
                borderRadius: 24,
                border: `1px dashed ${colorsV2.neutral40}`,
                backgroundColor: colorsV2.neutral0,
                boxShadow: shadows.neutralShadowToBot5,
                boxSizing: 'border-box',
              }}
            >
              <img
                src={q.image.path}
                alt={q.image.name ?? ''}
                style={{ maxWidth: '100%', maxHeight: '100%', borderRadius: 16, display: 'block' }}
              />
            </div>
          </div>
          {/* SectionTitle → Heading */}
          <div className="section-title" style={{ gridArea: 'section-title' }}>
            <ExerciseHeading title={q.title} hint={q.hint} />
          </div>
          {/* SectionAnswer — ItemSpeech + ItemRecommend */}
          <div className="section-answer" style={{ gridArea: 'section-answer' }}>
            <div
              className="item-speech"
              style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start' }}
            >
              {/* BlockItemFreeSpeech — max-width 360 padding 12px 0 20px */}
              <div
                className="block-item-free-speech"
                style={{ width: '100%', maxWidth: 360, padding: '12px 0 20px', display: 'grid', gap: 8, justifyItems: 'center' }}
              >
                <BubbleAvatar src={q.avatar?.path} alt="speaker" side="right" />
                {/* TODO(HOI-9 speech): cắm useVoiceRecorder port — hiện placeholder */}
                <RecordButtonPlaceholder
                  variant="do-speaking"
                  note="Tính năng nói tự do sẽ sớm có mặt"
                  testId="mini-mock-image-recorder-placeholder"
                />
              </div>
            </div>
            <div className="item-recommend">
              <HintSuggestion text={q.recommendAnswer} testId="mini-mock-image-hint" />
            </div>
          </div>
        </div>
      </div>
    </ExerciseCard>
  );
}
