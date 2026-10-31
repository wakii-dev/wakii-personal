// 46/55. vocab-word-completion — port doltech VocabWordCompletionPage
// (BlockItemVocabWordCompletionImage — ảnh max-height 200 radius 16 + answer
// theo answerType — CÙNG VocabAnswerLetter/VocabAnswerTextArea với
// vocab-listening-completion batch 2 nhưng nguồn là ẢNH thay vì audio:
//  - 'letter': dãy chữ (ExerciseLetterButtonBlank small — TEXT/PUNCT disabled,
//    BLANK điền; gõ PHÍM CHỮ điền blank đang chọn rồi tự nhảy blank CHƯA điền;
//    Backspace xoá/lùi; ←→ di chuyển).
//  - 'text-area': TextInputBox 320×52 radius 16 placeholder "Nhập từ tiếng Anh".
//
// Value contract (HOI-9): pairs-map — như vocab-listening-completion
// ('letter' → Record<blankKey, letter>; 'text-area' → {[answerKey]: text}).
import { useCallback, useEffect, useState } from 'react';

import type { ExerciseRendererProps } from '../registry';
import type { VocabWordCompletionQuestion } from '../types';
import { asPairsMap } from '../types';
import {
  ExerciseCard,
  ExerciseHeading,
  LetterButtonBlank,
  TextInputBox,
  useExerciseStyles,
} from './shared';

export function VocabWordCompletion({ question, value, onChange, disabled }: ExerciseRendererProps) {
  useExerciseStyles();
  const q = question as VocabWordCompletionQuestion;
  const answers = asPairsMap(value);
  const blanks = (q.scrambleWords ?? []).filter((word) => word.type === 'BLANK');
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
    <ExerciseCard testId="vocab-word-completion-card">
      <ExerciseHeading title={q.title} hint={q.hint} />
      {/* BlockItemVocabWordCompletionImage — ảnh max-height 200 radius 16 */}
      {q.image ? (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <img
            src={q.image.path}
            alt={q.image.name ?? ''}
            data-testid="vocab-word-completion-image"
            style={{ maxWidth: '100%', maxHeight: 200, objectFit: 'contain', borderRadius: 16 }}
          />
        </div>
      ) : null}
      {q.answerType === 'letter' ? (
        <div className="vocab-answer-letter" data-testid="vocab-word-completion-letter">
          <div style={{ display: 'flex', justifyContent: 'center', flexWrap: 'wrap', gap: 8, padding: '0 16px' }}>
            {(q.scrambleWords ?? []).map((word) => {
              if (word.type !== 'BLANK') {
                return (
                  <LetterButtonBlank key={word.key} size="small" text={word.value} disabled testId={`vwc-word-${word.key}`} />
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
                  testId={`vwc-blank-${word.key}`}
                />
              );
            })}
          </div>
        </div>
      ) : (
        <TextInputBox
          testId="vwc-text-area"
          value={answers[textKey] ?? ''}
          placeholder="Nhập từ tiếng Anh"
          disabled={disabled}
          onChange={setText}
        />
      )}
    </ExerciseCard>
  );
}
