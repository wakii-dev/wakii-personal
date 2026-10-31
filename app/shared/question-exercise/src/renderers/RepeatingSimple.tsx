// 20/24. repeating-simple — port doltech RepeatingSimplePage
// (BlockItemRepeatingSimpleSpeech + BlockItemRepeatingSimpleRecorder):
// bubble avatar PHẢI (ExerciseSpeechBubbleAvatarLayout — content nền trắng
// radius 16 viền neutral40, BubbleContent padding 16px 20px) chứa script
// (ItemConversationLine — words ẩn/hiện qua HideShowContent "Ẩn/Hiện nội
// dung", mặc định doltech contentVisible=true) + recorder LARGE
// (ButtonRecordButton 72px). Container: min-height 320 flex center.
//
// SPEECH INFRA PENDING (như repeating batch 1): useScriptedPCMSimple chưa có
// ở wakii → recorder PLACEHOLDER disabled, KHÔNG emit onChange.
// Value contract (HOI-9): speech-ref.
import { useState } from 'react';

import type { ExerciseRendererProps } from '../registry';
import type { RepeatingSimpleQuestion } from '../types';
import { asText } from '../types';
import {
  BubbleAvatar,
  ConversationLine,
  ExerciseCard,
  ExerciseHeading,
  HideShowButton,
  RecordButtonPlaceholder,
  useExerciseStyles,
} from './shared';
import { colorsV2 } from '../../../dol-theme';

export function RepeatingSimple({ question, disabled }: ExerciseRendererProps) {
  useExerciseStyles();
  const q = question as RepeatingSimpleQuestion;
  const [contentVisible, setContentVisible] = useState(true);
  const words: RepeatingSimpleQuestion['words'] =
    q.words ?? splitScriptWords(q.script);
  void asText;

  return (
    <ExerciseCard testId="repeating-simple-card">
      <ExerciseHeading title={q.title} hint={q.hint} />
      {/* RepeatingSimpleContent — Container min-height 320 flex center */}
      <div
        style={{
          minHeight: 320,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '0 16px',
        }}
      >
        <div style={{ minWidth: 320 }}>
          {/* BlockItemRepeatingSimpleSpeech — align flex-end gap 8 (bubble phải) */}
          <div
            data-testid="repeating-simple-speech"
            style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 8 }}
          >
            {!disabled ? (
              <HideShowButton
                type={contentVisible ? 'hide' : 'show'}
                testId="repeating-simple-toggle"
                onClick={() => setContentVisible((visible) => !visible)}
              />
            ) : null}
            {/* ExerciseSpeechBubbleAvatarLayout — avatar + content card */}
            <div style={{ display: 'flex', alignItems: 'flex-end', paddingBottom: 32 }}>
              <BubbleAvatar src={q.avatar?.path} alt="speaker" side="right" />
              <div
                style={{
                  backgroundColor: colorsV2.white100,
                  border: `1px solid ${colorsV2.neutral40}`,
                  borderRadius: 16,
                }}
              >
                {/* BubbleContent padding 16px 20px */}
                <div style={{ padding: '16px 20px' }}>
                  <ConversationLine
                    testId="repeating-simple-line"
                    words={words}
                    hidden={!contentVisible}
                    onPlayText={() => {
                      /* mock — speech/audio infra pending */
                    }}
                  />
                </div>
              </div>
            </div>
          </div>
          {/* BlockItemRepeatingSimpleRecorder — ButtonRecordButton large */}
          {/* TODO(HOI-9 speech): cắm useScriptedPCMSimple port — hiện placeholder */}
          <RecordButtonPlaceholder testId="repeating-simple-recorder-placeholder" />
        </div>
      </div>
    </ExerciseCard>
  );
}

/** Script không kèm words → tách word đơn giản (doltech splitToWordsForExercise). */
function splitScriptWords(script: string) {
  return script
    .split(' ')
    .filter((chunk) => chunk !== '')
    .map((chunk, index) => ({
      key: `rs-w${index}`,
      value: chunk,
      type: 'TEXT' as const,
    }));
}
