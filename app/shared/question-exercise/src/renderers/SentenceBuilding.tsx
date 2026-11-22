// 39/55. sentence-building — port doltech SentenceBuildingPage
// (BlockItemSentenceBuildingCharacterSpeech — bubble trái + SpeakIcon + answer
// 2 mode theo ExerciseSentenceBuildingInputModeEnum):
//  - 'arrangement' (doltech default — SentenceBuildingProgressModel.mode):
//    ArrangementAnswerSheet (giấy kẻ dòng rowHeight 62 + từ đã xếp Exercise
//    Button click GỠ — Answer paddingTop 16 paddingBottom 6, list wrap gap 8,
//    sheet min-height 124 innerBorder top gray20) + ArrangementWordSelection
//    (bank WordTile click ĐIỀN, guard số từ).
//  - 'writing': WritingTextContent ô nhập (wakii dùng WritingTextArea —
//    TextAreaContentSimple 500/16-24; placeholder "Nhập câu").
//
// Value contract (HOI-9): ordered-ids — mode arrangement (mặc định); mode
// 'writing' renderer phát string — contract ghi theo mode mặc định.
import { useState } from 'react';

import type { ExerciseRendererProps } from '../registry';
import type { SentenceBuildingQuestion } from '../types';
import { asOrderedIds, asText } from '../types';
import { colorsV2 } from '../../../dol-theme';
import {
  AnswerLinePaper,
  ConversationBubble,
  ExerciseCard,
  ExerciseHeading,
  SpeakIcon,
  WordTile,
  WritingTextArea,
  useExerciseStyles,
} from './shared';

export function SentenceBuilding({ question, value, onChange, disabled }: ExerciseRendererProps) {
  useExerciseStyles();
  const q = question as SentenceBuildingQuestion;
  const filledKeys = asOrderedIds(value);
  const valueOf = new Map(q.options.map((option) => [option.key, option.value]));
  const usedOptions = new Set(filledKeys);
  const [playing, setPlaying] = useState(false);

  if (q.inputMode === 'writing') {
    return (
      <ExerciseCard testId="sentence-building-card">
        <ExerciseHeading title={q.title} hint={q.hint} />
        <SpeechBubble q={q} playing={playing} onPlay={() => setPlaying((p) => !p)} />
        <WritingTextArea
          testId="sentence-building-writing"
          value={asText(value)}
          placeholder={q.placeholder ?? 'Nhập câu'}
          disabled={disabled}
          onChange={onChange}
        />
      </ExerciseCard>
    );
  }

  const place = (optionKey: string) => {
    if (disabled || usedOptions.has(optionKey)) return;
    onChange([...filledKeys, optionKey]);
  };
  const removeAt = (wordKey: string) => {
    if (disabled) return;
    onChange(filledKeys.filter((key) => key !== wordKey));
  };

  return (
    <ExerciseCard testId="sentence-building-card">
      <ExerciseHeading title={q.title} hint={q.hint} />
      <SpeechBubble q={q} playing={playing} onPlay={() => setPlaying((p) => !p)} />
      {/* FormModeArrangement — verticalSpace(40) */}
      <div className="answer-mode-arrangement" data-testid="sentence-building-arrangement" style={{ display: 'grid', gap: 40 }}>
        {/* ArrangementAnswerSheet — min-height 124 innerBorder top gray20 */}
        <div
          className="arrangement-answer-sheet"
          style={{ position: 'relative', minHeight: 124, borderTop: `1px solid ${colorsV2.gray20}` }}
        >
          <AnswerLinePaper rowHeight={62} />
          <div
            className="arrangement-answer-list"
            style={{ position: 'relative', display: 'flex', flexWrap: 'wrap', gap: 8, paddingTop: 16, paddingBottom: 6 }}
          >
            {filledKeys.map((wordKey) => (
              <span key={wordKey} className="arrangement-answer" style={{ paddingTop: 16, paddingBottom: 6 }}>
                <WordTile
                  testId={`sentence-building-filled-${wordKey}`}
                  text={valueOf.get(wordKey)}
                  onClick={() => removeAt(wordKey)}
                />
              </span>
            ))}
          </div>
        </div>
        {/* ArrangementWordSelection — bank wrap gap 8 */}
        <div className="arrangement-word-selection" style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {q.options.map((option) => (
            <WordTile
              key={option.key}
              testId={`sentence-building-option-${option.key}`}
              text={option.value}
              empty={usedOptions.has(option.key)}
              disabled={disabled}
              onClick={() => place(option.key)}
            />
          ))}
        </div>
      </div>
    </ExerciseCard>
  );
}

/** BlockItemSentenceBuildingCharacterSpeech — grid auto/1fr + bubble trái. */
function SpeechBubble({
  q,
  playing,
  onPlay,
}: {
  q: SentenceBuildingQuestion;
  playing: boolean;
  onPlay: () => void;
}) {
  return (
    <div
      className="block-item-character-speech"
      data-testid="sentence-building-speech"
      style={{ display: 'grid', gridTemplateColumns: 'auto minmax(0, 1fr)', alignItems: 'center', paddingRight: 32 }}
    >
      <span style={{ display: 'inline-flex', marginRight: 8 }}>
        <SpeakIcon size={24} playing={playing} onClick={onPlay} label="Phát đọc câu mẫu" />
      </span>
      <ConversationBubble maxWidth="70%" testId="sentence-building-bubble">
        <span style={{ fontSize: 18, lineHeight: '28px', fontWeight: 500, color: colorsV2.black100 }}>
          {q.sentence}
        </span>
      </ConversationBubble>
    </div>
  );
}
