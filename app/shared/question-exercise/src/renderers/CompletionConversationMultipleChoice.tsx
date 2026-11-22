// 49/55. completion-conversation-multiple-choice — port doltech
// CompletionConversationMultipleChoicePage (SpeechLines: DOL bubble trái
// avatar + ItemConversationLine; USER bubble PHẢI nền blue10 viền blue60 chứa
// đáp án đã chọn — SpeakIcon 28 + text medium/18-24, trống → ExerciseText
// BlankText active; + AnswerSelection: grid 1 cột gap 12 padding `60px 0 40px`
// — chọn 1 replace).
//
// Value contract (HOI-9): string — optionKey đã chọn.
import { useState } from 'react';

import type { ExerciseRendererProps } from '../registry';
import type { CompletionConversationMultipleChoiceQuestion } from '../types';
import { asText } from '../types';
import { colorsV2 } from '../../../dol-theme';
import {
  BlankAnswerText,
  BubbleAvatar,
  ConversationBubble,
  ConversationLine,
  ExerciseCard,
  ExerciseHeading,
  OptionCard,
  OptionCardText,
  SpeakIcon,
  useExerciseStyles,
} from './shared';

export function CompletionConversationMultipleChoice({
  question,
  value,
  onChange,
  disabled,
}: ExerciseRendererProps) {
  useExerciseStyles();
  const q = question as CompletionConversationMultipleChoiceQuestion;
  const selectedKey = asText(value) || null;
  const selectedValue = q.options.find((option) => option.key === selectedKey)?.value;
  const [playingSentenceId, setPlayingSentenceId] = useState<string | null>(null);

  return (
    <ExerciseCard testId="completion-conversation-multiple-choice-card">
      <ExerciseHeading title={q.title} hint={q.hint} />
      {/* BlockItemCompletionConversationMultipleChoiceSpeechLines */}
      <div data-testid="ccmc-lines" style={{ position: 'relative', display: 'grid', gap: 12 }}>
        {q.sentences.map((sentence) => {
          const speaker = q.speakers.find((entry) => entry.type === sentence.speakerType);
          if (sentence.speakerType === 'USER') {
            // ConversationSpeakerUser — bubble phải nền blue10 viền blue60
            return (
              <div
                key={sentence.id}
                className="conversation-speaker-user"
                data-testid={`ccmc-user-line-${sentence.id}`}
                style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 4 }}
              >
                <BubbleAvatar src={speaker?.avatar?.path} side="right" />
                <ConversationBubble maxWidth="70%" testId={`ccmc-user-bubble-${sentence.id}`}>
                  <span
                    className="speaker-bubble"
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                      padding: '12px 16px',
                      backgroundColor: colorsV2.blue10,
                      border: `1px solid ${colorsV2.blue60}`,
                      borderRadius: 16,
                      minWidth: 120,
                    }}
                  >
                    {selectedValue ? (
                      <>
                        <SpeakIcon
                          size={28}
                          playing={playingSentenceId === sentence.id}
                          onClick={() => setPlayingSentenceId(sentence.id)}
                          label="Phát đọc đáp án"
                        />
                        <span style={{ fontSize: 18, lineHeight: '24px', fontWeight: 500, color: colorsV2.neutral180 }}>
                          {selectedValue}
                        </span>
                      </>
                    ) : (
                      <BlankAnswerText active testId={`ccmc-user-blank-${sentence.id}`} />
                    )}
                  </span>
                </ConversationBubble>
              </div>
            );
          }
          // ConversationSpeakerDol — bubble trái avatar + line
          return (
            <div
              key={sentence.id}
              data-testid={`ccmc-dol-line-${sentence.id}`}
              style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 4 }}
            >
              <BubbleAvatar src={speaker?.avatar?.path} side="left" />
              <ConversationBubble maxWidth="70%">
                <ConversationLine
                  words={sentence.words ?? [{ key: `${sentence.id}-text`, value: sentence.script, type: 'TEXT' }]}
                  onPlayText={() => setPlayingSentenceId(sentence.id)}
                  playing={playingSentenceId === sentence.id}
                  disabled={disabled}
                  testId={`ccmc-line-${sentence.id}`}
                />
              </ConversationBubble>
            </div>
          );
        })}
      </div>
      {/* AnswerSelection — grid 1 cột gap 12 padding 60px 0 40px */}
      <div
        className="block-item-completion-sentence-multiple-choice-answer selection"
        data-testid="ccmc-grid"
        style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 12, padding: '60px 0 40px' }}
      >
        {q.options.map((option, index) => (
          <OptionCard
            key={option.key}
            testId={`ccmc-option-${option.key}`}
            selected={selectedKey === option.key}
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
