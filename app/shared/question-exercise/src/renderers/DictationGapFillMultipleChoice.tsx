// 27/36. dictation-gap-fill-multiple-choice — port doltech
// DictationGapFillMultipleChoicePage (BlockItemDictationGapFillMultipleChoice
// Audio — ExerciseSpeechBubbleAvatarLayout bubble chứa
// ItemAudioGapFillMultipleChoiceLine: loa 24 + word flow, BLANK hiển thị đáp
// án qua ExerciseTextBlankText + AnswerSelection): nghe câu khuyết, chọn
// option thay blank — chọn 1 (setUserAnswers replace).
//
// Value contract (HOI-9): string — optionKey đã chọn.
import { useState } from 'react';

import type { ExerciseRendererProps } from '../registry';
import type { DictationGapFillMultipleChoiceQuestion } from '../types';
import { asText } from '../types';
import { colorsV2 } from '../../../dol-theme';
import {
  AudioWordLine,
  BlankAnswerText,
  BubbleAvatar,
  ExerciseCard,
  ExerciseHeading,
  OptionCard,
  OptionCardText,
  useExerciseStyles,
} from './shared';

export function DictationGapFillMultipleChoice({
  question,
  value,
  onChange,
  disabled,
}: ExerciseRendererProps) {
  useExerciseStyles();
  const q = question as DictationGapFillMultipleChoiceQuestion;
  const selected = asText(value);
  const [playing, setPlaying] = useState(false);
  const valueOf = new Map(q.options.map((o) => [o.key, o.value]));
  const answeredValue = selected ? valueOf.get(selected) : undefined;

  return (
    <ExerciseCard testId="dictation-gap-fill-mc-card">
      <ExerciseHeading title={q.title} hint={q.hint} />
      {/* BlockItemDictationGapFillMultipleChoiceAudio — bubble avatar + line */}
      {q.audio ? (
        <div
          data-testid="dgfm-audio-bubble"
          style={{ display: 'flex', alignItems: 'flex-end', paddingBottom: 32 }}
        >
          <BubbleAvatar src={q.avatar?.path} alt="speaker" side="left" />
          <div
            style={{
              backgroundColor: colorsV2.white100,
              border: `1px solid ${colorsV2.neutral40}`,
              borderRadius: 16,
              padding: '16px 20px',
            }}
          >
            <AudioWordLine
              words={q.words}
              audioPlaying={playing}
              disabled={disabled}
              onPlayAudio={() => setPlaying((p) => !p)}
              renderBlank={(word) => (
                <BlankAnswerText testId={`dgfm-blank-${word.key}`} text={answeredValue} />
              )}
            />
          </div>
        </div>
      ) : null}
      {/* AnswerSelection — grid minmax(0,1fr) gap 12 (desktop 2 cột) */}
      <div
        className="block-item-dictation-gap-fill-multiple-choice-answer selection"
        data-testid="dgfm-grid"
        style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 12 }}
      >
        {q.options.map((option, index) => (
          <OptionCard
            key={option.key}
            testId={`dgfm-option-${option.key}`}
            selected={selected === option.key}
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
