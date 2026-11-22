// 14/24. vocab-listening-completion — port doltech VocabListeningCompletionPage
// (question-pages/VocabListeningCompletionPage/components/
// BlockItemVocabListeningCompletionAudio — AudioButtonBlueStyleAnimate 92px —
// + BlockItemVocabListeningCompletionAnswer):
//  - answerType 'letter' → VocabAnswerLetter: dãy chữ center wrap gap 8
//    padding 0 16 (ExerciseLetterButtonBlank size small: TEXT/PUNCT disabled,
//    BLANK điền — click chọn blank; gõ PHÍM CHỮ điền blank đang chọn rồi tự
//    nhảy blank CHƯA điền kế; Backspace xoá / lùi; ←→ di chuyển — port
//    useKeyboardEventHandler).
//  - answerType 'text-area' → VocabAnswerTextArea: TextInputBox 320×52
//    radius 16 placeholder "Nhập từ tiếng Anh".
// (Result vocab item ExerciseVocabResultItem — branch submitted, engine.)
//
// Value contract (HOI-9): pairs-map — 'letter' → Record<blankKey, letter>;
// 'text-area' → { [answerKey]: text } (answerKey = vocabTerm.key ?? q.answerKey
// ?? 'term' — ghi chú ở types.ts).
import { useCallback, useEffect, useState } from 'react';

import type { ExerciseRendererProps } from '../registry';
import type { VocabListeningCompletionQuestion } from '../types';
import { asPairsMap } from '../types';
import {
  AudioButtonBlue,
  ExerciseCard,
  ExerciseHeading,
  LetterButtonBlank,
  TextInputBox,
  useExerciseStyles,
} from './shared';

export function VocabListeningCompletion({ question, value, onChange, disabled }: ExerciseRendererProps) {
  useExerciseStyles();
  const q = question as VocabListeningCompletionQuestion;
  const answers = asPairsMap(value);
  const blanks = (q.scrambleWords ?? []).filter((w) => w.type === 'BLANK');
  const [selectedBlankIndex, setSelectedBlankIndex] = useState(0);
  const selectedBlankKey = blanks[selectedBlankIndex]?.key;
  const textKey = q.vocabTerm?.key ?? q.answerKey ?? 'term';

  const setText = (next: string) => {
    const trimmed = next.trim();
    const merged = { ...answers };
    if (trimmed === '') delete merged[textKey];
    else merged[textKey] = trimmed;
    onChange(merged);
  };

  const moveToPrevBlank = useCallback(() => {
    setSelectedBlankIndex((prev) => (prev > 0 ? prev - 1 : prev));
  }, []);
  const moveToNextBlank = useCallback(() => {
    setSelectedBlankIndex((prev) => (prev < blanks.length - 1 ? prev + 1 : prev));
  }, [blanks.length]);

  // VocabAnswerLetter useKeyboardEventHandler — gõ chữ / Backspace / ←→
  useEffect(() => {
    if (disabled || q.answerType !== 'letter') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'ArrowLeft') {
        moveToPrevBlank();
        return;
      }
      if (e.key === 'ArrowRight') {
        moveToNextBlank();
        return;
      }
      if (e.key === 'Backspace') {
        e.preventDefault();
        const currentAnswer = selectedBlankKey ? answers[selectedBlankKey] : undefined;
        if (!currentAnswer) {
          // lùi blank trước + xoá đáp án blank trước (nếu có)
          const prevBlank = blanks[selectedBlankIndex - 1];
          if (prevBlank && answers[prevBlank.key]) {
            const merged = { ...answers };
            delete merged[prevBlank.key];
            onChange(merged);
          }
          moveToPrevBlank();
          return;
        }
        const merged = { ...answers };
        delete merged[selectedBlankKey as string];
        onChange(merged);
        return;
      }
      if (/^[a-zA-Z]$/.test(e.key) && selectedBlankKey) {
        // điền chữ vào blank đang chọn → nhảy blank CHƯA điền kế (doltech
        // firstNotAnsweredBlankIndex, trừ blank hiện tại)
        const merged = { ...answers, [selectedBlankKey]: e.key.toUpperCase() };
        onChange(merged);
        const firstNotAnswered = blanks.findIndex(
          (blank, index) => index !== selectedBlankIndex && !merged[blank.key],
        );
        if (firstNotAnswered > -1) setSelectedBlankIndex(firstNotAnswered);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [answers, blanks, disabled, moveToNextBlank, moveToPrevBlank, onChange, q.answerType, selectedBlankIndex, selectedBlankKey]);

  return (
    <ExerciseCard testId="vocab-listening-completion-card">
      <ExerciseHeading title={q.title} hint={q.hint} />
      {/* BlockItemVocabListeningCompletionAudio — AudioButtonBlue 92px */}
      {q.audio ? (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <AudioButtonBlue size="92px" url={q.audio.url} label="Phát audio" />
        </div>
      ) : null}
      {q.answerType === 'letter' ? (
        // VocabAnswerLetter — Words: center wrap gap 8 padding 0 16
        <div className="vocab-answer-letter" data-testid="vocab-answer-letter">
          <div style={{ display: 'flex', justifyContent: 'center', flexWrap: 'wrap', gap: 8, padding: '0 16px' }}>
            {(q.scrambleWords ?? []).map((word) => {
              if (word.type !== 'BLANK') {
                return (
                  <LetterButtonBlank
                    key={word.key}
                    size="small"
                    text={word.value}
                    disabled
                    testId={`vlc-word-${word.key}`}
                  />
                );
              }
              const currentAnswer = answers[word.key];
              return (
                <LetterButtonBlank
                  key={word.key}
                  size="small"
                  text={currentAnswer}
                  active={selectedBlankKey === word.key && !disabled}
                  disabled={disabled}
                  onClick={() => {
                    const index = blanks.findIndex((blank) => blank.key === word.key);
                    if (index > -1) setSelectedBlankIndex(index);
                  }}
                  testId={`vlc-blank-${word.key}`}
                />
              );
            })}
          </div>
        </div>
      ) : (
        // VocabAnswerTextArea — placeholder "Nhập từ tiếng Anh"
        <TextInputBox
          testId="vlc-text-area"
          value={answers[textKey] ?? ''}
          placeholder="Nhập từ tiếng Anh"
          disabled={disabled}
          onChange={setText}
        />
      )}
    </ExerciseCard>
  );
}
