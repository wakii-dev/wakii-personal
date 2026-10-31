// 19/24. conversation — port doltech ConversationPage (BlockContentIntro →
// BlockContentConversation → BlockItemConversationTitleCover +
// BlockItemConversationLines): cover 175×175 radius 32 + title (ExerciseH2
// 800/24-32) + icon loa 28; các line hiện DẦN theo currentSentenceIndex
// (BlockItemConversationLines filter sentenceIndex <= current):
//  - NARRATOR: line max-width 600 (ConversationSpeakerNarrator).
//  - DOL: avatar trái + bubble (ConversationSpeakerDol — bubble maxWidth 70%).
//  - USER: avatar phải + bubble (ConversationSpeakerUser → recorder
//    ButtonRecordButton medium). SPEECH INFRA PENDING → placeholder disabled.
// Mock tương tác: bấm loa line DOL/NARRATOR HIỆN TẠI = mô phỏng hết audio →
// sang line kế (doltech handleAudioEnd → toNextSentence); line USER là điểm
// dừng (recorder disabled). disabled (review) → hiện TOÀN bộ line.
//
// Value contract (HOI-9): pairs-map — Record<sentenceId, speechRef>
// (placeholder chưa emit cho tới khi cắm recorder thật).
import { useState } from 'react';

import type { ExerciseRendererProps } from '../registry';
import type {
  ConversationQuestion,
  ConversationSentence,
  ConversationSpeaker,
} from '../types';
import {
  BubbleAvatar,
  ConversationBubble,
  ConversationLine,
  ExerciseCard,
  RecordButtonPlaceholder,
  SpeakIcon,
  useExerciseStyles,
} from './shared';
import { colorsV2 } from '../../../dol-theme';

export function Conversation({ question, disabled }: ExerciseRendererProps) {
  useExerciseStyles();
  const q = question as ConversationQuestion;
  // doltech currentSentenceIndex — line cuối đang chờ; review hiện hết
  const [currentSentenceIndex, setCurrentSentenceIndex] = useState(0);
  const visibleCount = disabled ? q.sentences.length : currentSentenceIndex + 1;
  const speakerOf = (speakerType: string): ConversationSpeaker | undefined =>
    q.speakers.find((speaker) => speaker.type === speakerType);

  // doltech handleAudioEnd — line hiện tại phát xong → line kế
  const advanceIfCurrent = (index: number) => {
    if (disabled || index !== currentSentenceIndex) return;
    setCurrentSentenceIndex((prev) => Math.min(prev + 1, q.sentences.length - 1));
  };

  return (
    <ExerciseCard testId="conversation-card">
      {/* BlockItemConversationTitleCover — cover 175×175 radius 32 + H2 title */}
      <div style={{ display: 'grid', gap: 20, justifyItems: 'center' }}>
        {q.cover ? (
          <span style={{ display: 'flex', justifyContent: 'center' }}>
            <img
              src={q.cover.path}
              alt={q.cover.name ?? ''}
              style={{ width: 175, height: 175, objectFit: 'cover', borderRadius: 32 }}
            />
          </span>
        ) : null}
        <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
          <SpeakIcon size={28} label="Phát đọc tiêu đề" />
          {q.title ? (
            <span style={{ fontSize: 24, lineHeight: '32px', fontWeight: 800, color: colorsV2.neutral180 }}>
              {q.title}
            </span>
          ) : null}
        </span>
      </div>
      {/* BlockItemConversationLines — LineContent padding 12px 0, gap 16 */}
      <div style={{ padding: '12px 0', display: 'grid', gap: 16 }}>
        {q.sentences.slice(0, visibleCount).map((sentence, index) => (
          <ConversationRow
            key={sentence.id}
            sentence={sentence}
            speaker={speakerOf(sentence.speakerType)}
            isCurrent={index === currentSentenceIndex && !disabled}
            onAudioEnd={() => advanceIfCurrent(index)}
          />
        ))}
      </div>
    </ExerciseCard>
  );
}

function ConversationRow({
  sentence,
  speaker,
  isCurrent,
  onAudioEnd,
}: {
  sentence: ConversationSentence;
  speaker?: ConversationSpeaker;
  isCurrent: boolean;
  onAudioEnd: () => void;
}) {
  const line = (
    <ConversationLine
      testId={`conversation-line-${sentence.id}`}
      words={
        sentence.words ?? splitScriptWords(sentence.id, sentence.script)
      }
    />
  );

  // NARRATOR — ConversationSpeakerNarrator: max-width 600, không avatar/bubble
  if (sentence.speakerType === 'NARRATOR') {
    return (
      <div style={{ maxWidth: 600 }} data-testid={`conversation-row-${sentence.id}`}>
        <div style={{ display: 'inline-flex', alignItems: 'flex-end', gap: 4 }}>
          {line}
          {isCurrent ? <MockPlayNext onEnded={onAudioEnd} /> : null}
        </div>
      </div>
    );
  }

  const avatar = (
    <BubbleAvatar
      src={speaker?.avatar?.path}
      alt={speaker?.name}
      side={sentence.speakerType === 'USER' ? 'left' : 'right'}
    />
  );

  // USER — ConversationSpeakerUser: bubble PHẢI + recorder medium
  if (sentence.speakerType === 'USER') {
    return (
      <div
        data-testid={`conversation-row-${sentence.id}`}
        style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 8 }}
      >
        {avatar}
        <ConversationBubble maxWidth="70%">
          <div style={{ display: 'grid', gap: 16 }}>
            {line}
            {/* ItemConversationRecorder → ButtonRecordButton size medium */}
            <RecordButtonPlaceholder
              size="medium"
              note="Tính năng hội thoại sẽ sớm có mặt"
              testId={`conversation-recorder-${sentence.id}`}
            />
          </div>
        </ConversationBubble>
      </div>
    );
  }

  // DOL — ConversationSpeakerDol: avatar trái + bubble maxWidth 70%
  return (
    <div
      data-testid={`conversation-row-${sentence.id}`}
      style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 8 }}
    >
      {avatar}
      <ConversationBubble maxWidth="70%">
        <div style={{ display: 'inline-flex', alignItems: 'flex-end', gap: 4 }}>
          {line}
          {isCurrent ? <MockPlayNext onEnded={onAudioEnd} /> : null}
        </div>
      </ConversationBubble>
    </div>
  );
}

/**
 * Nút mô phỏng "hết audio" — doltech tự advance qua audioStore onAudioEnd
 * (speech/audio infra pending): bấm = mô phỏng audio kết thúc → line kế.
 */
function MockPlayNext({ onEnded }: { onEnded: () => void }) {
  return (
    <button
      type="button"
      data-testid="conversation-advance"
      aria-label="Mô phỏng hết audio — sang câu kế"
      onClick={onEnded}
      style={{
        padding: '4px 10px',
        fontSize: 12,
        lineHeight: '16px',
        fontWeight: 600,
        color: colorsV2.neutral120,
        backgroundColor: colorsV2.neutral10,
        border: `1px solid ${colorsV2.neutral20}`,
        borderRadius: 999,
        cursor: 'pointer',
        userSelect: 'none',
      }}
    >
      tiếp tục ›
    </button>
  );
}

/** Script không kèm words → tách word đơn giản (doltech splitToWordsForExercise). */
function splitScriptWords(sentenceId: string, script: string) {
  return script
    .split(' ')
    .filter((chunk) => chunk !== '')
    .map((chunk, index) => ({
      key: `${sentenceId}-w${index}`,
      value: chunk,
      type: 'TEXT' as const,
    }));
}
