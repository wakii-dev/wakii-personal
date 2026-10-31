// 28/36. dictation-gap-fill-selection — port doltech
// DictationGapFillSelectionPage (BlockItemDictationGapFillSelectionAnswer —
// ItemAudioGapFillLine + ExerciseTextBlankSelection + WordOptionSelection):
// câu nhiều blank — bấm ô trống (89×48) CHỌN blank, click chữ ở bank ĐIỀN
// vào blank đang chọn rồi tự nhảy blank chưa điền kế tiếp, click chữ đã điền
// GỠ (removeUserAnswers + giữ blank đang chọn); bank WordButton center wrap
// gap 8, đã dùng = empty, guard userAnswers.length < blanks.length; answer
// paddingBottom 32 / selection paddingTop 32.
//
// Value contract (HOI-9): pairs-map — Record<blankKey, optionKey>
// (doltech userAnswers [{blankKey, answerKey}]).
import { useEffect, useState } from 'react';

import type { ExerciseRendererProps } from '../registry';
import type { DictationGapFillSelectionQuestion } from '../types';
import { asPairsMap } from '../types';
import {
  AudioWordLine,
  BlankSelectBox,
  ExerciseCard,
  ExerciseHeading,
  WordButton,
  useExerciseStyles,
} from './shared';

export function DictationGapFillSelection({
  question,
  value,
  onChange,
  disabled,
}: ExerciseRendererProps) {
  useExerciseStyles();
  const q = question as DictationGapFillSelectionQuestion;
  const answers = asPairsMap(value);
  const blanks = q.words.filter((w) => w.type === 'BLANK');
  const blankKeys = blanks.map((w) => w.key);
  // doltech useEffect [words]: blank đầu tiên được chọn mặc định
  const [selectedBlankKey, setSelectedBlankKey] = useState<string | null>(blankKeys[0] ?? null);
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    setSelectedBlankKey(blankKeys[0] ?? null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q.words]);
  const valueOf = new Map(q.options.map((o) => [o.key, o.value]));
  const usedOptionKeys = new Set(Object.values(answers));

  const place = (optionKey: string) => {
    if (disabled || !selectedBlankKey) return;
    if (Object.keys(answers).length >= blankKeys.length) return; // doltech guard
    onChange({ ...answers, [selectedBlankKey]: optionKey });
    // tự nhảy blank chưa điền kế tiếp (doltech notAnsweredBlanks[0])
    const nextBlank = blankKeys.find(
      (key) => key !== selectedBlankKey && answers[key] === undefined,
    );
    setSelectedBlankKey(nextBlank ?? null);
  };
  const removeAt = (blankKey: string) => {
    if (disabled) return;
    const next = { ...answers };
    delete next[blankKey];
    onChange(next);
    setSelectedBlankKey(blankKey); // doltech removeUserAnswers + select lại blank
  };

  return (
    <ExerciseCard testId="dictation-gap-fill-selection-card">
      <ExerciseHeading title={q.title} hint={q.hint} />
      {/* Answer — paddingBottom 32 */}
      <div style={{ paddingBottom: 32 }}>
        <AudioWordLine
          testId="dgfs-line"
          words={q.words}
          audioPlaying={playing}
          disabled={disabled}
          onPlayAudio={() => setPlaying((p) => !p)}
          renderBlank={(word) => (
            <BlankSelectBox
              testId={`dgfs-blank-${word.key}`}
              text={answers[word.key] ? valueOf.get(answers[word.key]) : undefined}
              active={selectedBlankKey === word.key}
              disabled={disabled}
              onSelect={() => setSelectedBlankKey(word.key)}
              onRemove={() => removeAt(word.key)}
            />
          )}
        />
      </div>
      {/* Selection — WordOptionSelection paddingTop 32, center wrap gap 8 */}
      <div
        className="word-option-selection"
        data-testid="dgfs-bank"
        style={{ display: 'flex', justifyContent: 'center', flexWrap: 'wrap', gap: 8, paddingTop: 32 }}
      >
        {q.options.map((option) => (
          <WordButton
            key={option.key}
            testId={`dgfs-option-${option.key}`}
            text={option.value}
            empty={usedOptionKeys.has(option.key)}
            disabled={disabled || Object.keys(answers).length >= blankKeys.length}
            onClick={() => place(option.key)}
          />
        ))}
      </div>
    </ExerciseCard>
  );
}
