// 48/55. vocab-word-multiple-choice-audio — port doltech
// VocabWordMultipleChoiceAudioPage (BlockItemVocabWordMultipleChoiceAudioImage
// — ảnh max-height 200 + AnswerSelection: grid minmax(304px, max-content)
// (≥744 320px) center gap 12; ExerciseOptionAudioNumber — chip số 28×28 +
// wave visualizer padding 2px 20px 2px 12px (wakii mock glyph ▶ + cột sóng
// mock — wavesurfer là audio infra, TODO cắm thật).
// bấm option CHỌN + phát audio option đó (audio url / pronounce / text theo
// inputType — playback mock như batch 1+2)).
//
// Value contract (HOI-9): string — optionKey đã chọn.
import { useState } from 'react';

import type { ExerciseRendererProps } from '../registry';
import type { VocabWordMultipleChoiceAudioQuestion } from '../types';
import { asText } from '../types';
import {
  ExerciseCard,
  ExerciseHeading,
  OptionAudioChip,
  OptionCard,
  useExerciseStyles,
} from './shared';

export function VocabWordMultipleChoiceAudio({
  question,
  value,
  onChange,
  disabled,
}: ExerciseRendererProps) {
  useExerciseStyles();
  const q = question as VocabWordMultipleChoiceAudioQuestion;
  const selectedKey = asText(value) || null;
  const [playingKey, setPlayingKey] = useState<string | null>(null);

  const play = (optionKey: string) => {
    const option = q.options.find((entry) => entry.key === optionKey);
    const url = option?.audio?.url;
    if (!url) return; // 'pronounce'/'text' cần speech infra — mock no-op
    setPlayingKey(optionKey);
    try {
      const Ctor = (globalThis as { Audio?: typeof Audio }).Audio;
      const el = Ctor ? new Ctor(url) : null;
      el?.play()?.catch?.(() => undefined);
    } catch {
      /* jsdom / môi trường không audio — bỏ qua */
    }
  };

  return (
    <ExerciseCard testId="vocab-word-multiple-choice-audio-card">
      <ExerciseHeading title={q.title} hint={q.hint} />
      {q.image ? (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <img
            src={q.image.path}
            alt={q.image.name ?? ''}
            data-testid="vocab-word-multiple-choice-audio-image"
            style={{ maxWidth: '100%', maxHeight: 200, objectFit: 'contain', borderRadius: 16 }}
          />
        </div>
      ) : null}
      {/* AnswerSelection — ExerciseOptionAudioNumber cards */}
      <div
        className="block-item-vocab-word-multiple-choice-audio-answer selection"
        data-testid="vwmca-grid"
        style={{
          display: 'grid',
          gridTemplateColumns: 'minmax(304px, max-content)',
          justifyContent: 'center',
          gap: 12,
        }}
      >
        {q.options.map((option, index) => (
          <OptionCard
            key={option.key}
            testId={`vwmca-option-${option.key}`}
            selected={selectedKey === option.key}
            fill
            disabled={disabled}
            onClick={() => onChange(option.key)}
          >
            <OptionAudioChip
              no={index + 1}
              playing={playingKey === option.key}
              selected={selectedKey === option.key}
              disabled={disabled}
              onClick={() => play(option.key)}
              testId={`vwmca-audio-${option.key}`}
            />
          </OptionCard>
        ))}
      </div>
    </ExerciseCard>
  );
}
