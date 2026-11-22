// 1/12. dictation — port doltech DictationPage FormModeGapFill
// (question-pages/DictationPage/components/BlockItemDictationForm/FormModeGapFill):
// script thành dãy word; TEXT = field-line readonly, PUNCTUATION = text,
// BLANK = ô điền (ExerciseFieldLineText) — container flex wrap, ô điền rộng
// theo calculateTextLength(đáp án đúng), nằm trên answer-line paper
// (ExerciseAnswerLinePaper rowHeight 46 / spacing 16).
//
// Value contract (HOI-9): string — TOÀN BÀI text (TEXT words + đáp án các
// blank) join bằng ' '. Mapping ngược: token i (tách ' ') = blank thứ i
// (dictation blank là 1 từ; user gõ space trong blank làm lệch map — giới
// hạn v1, ghi chú TODO nâng contract chunked-string khi engine cần).
import type { DictationQuestion } from '../types';
import { asText } from '../types';
import type { ExerciseRendererProps } from '../registry';
import {
  AnswerLinePaper,
  ExerciseCard,
  ExerciseHeading,
  FieldLineInput,
  textMedium16,
  useExerciseStyles,
} from './shared';

/** Độ dài ước lượng input — doltech calculateTextLength (≈8px/chữ, min 64). */
export function approxTextWidth(text?: string): number {
  return Math.max(64, (text?.length ?? 0) * 8 + 8);
}

/**
 * Tách value string thành đáp án-per-blank: stream token = value split ' ';
 * consume đúng THỨ TỰ các literal (TEXT words) — token còn lại = đáp án blank
 * theo thứ tự xuất hiện (contract note ở header).
 */
export function blankTokensOf(value: string, words: DictationQuestion['words']): string[] {
  const stream = value.split(' ').filter((t) => t !== '');
  const literals = words
    .filter((w) => w.type === 'TEXT')
    .map((w) => w.value);
  const tokens: string[] = [];
  let li = 0;
  for (const token of stream) {
    if (li < literals.length && token === literals[li]) {
      li += 1;
      continue;
    }
    tokens.push(token);
  }
  return tokens;
}

export function Dictation({ question, value, onChange, disabled }: ExerciseRendererProps) {
  useExerciseStyles();
  const q = question as DictationQuestion;
  const blankAnswers = blankTokensOf(asText(value), q.words);

  const emit = (blankIndex: number, next: string) => {
    const tokens: Array<string | undefined> = [...blankAnswers];
    tokens[blankIndex] = next.trim() === '' ? undefined : next.trim();
    const parts: string[] = [];
    let cursor = 0;
    for (const word of q.words) {
      if (word.type === 'PUNCTUATION') continue;
      if (word.type === 'BLANK') {
        const token = tokens[cursor++];
        if (token) parts.push(token);
      } else if (word.value) {
        parts.push(word.value);
      }
    }
    onChange(parts.join(' '));
  };

  let blankOrdinal = 0;
  return (
    <ExerciseCard testId="dictation-card">
      <ExerciseHeading title={q.title} hint={q.hint} />
      <div
        className="form-mode-gap-fill"
        style={{
          position: 'relative',
          display: 'flex',
          flexWrap: 'wrap',
          columnGap: 16,
          rowGap: 8,
          alignItems: 'center',
        }}
      >
        <AnswerLinePaper rowHeight={46} rowSpacing={16} />
        {q.words.map((word) => {
          if (word.type === 'PUNCTUATION') {
            return (
              <span key={word.key} style={{ ...textMedium16, position: 'relative' }}>
                {word.value}
              </span>
            );
          }
          if (word.type === 'TEXT') {
            return (
              <span key={word.key} style={{ position: 'relative' }}>
                <FieldLineInput value={word.value} width={approxTextWidth(word.value)} disabled />
              </span>
            );
          }
          const index = blankOrdinal++;
          return (
            <span key={word.key} style={{ position: 'relative' }}>
              <FieldLineInput
                testId={`dictation-blank-${word.key}`}
                value={blankAnswers[index] ?? ''}
                width={approxTextWidth(word.value)}
                placeholder="…"
                disabled={disabled}
                onChange={(next) => emit(index, next)}
              />
            </span>
          );
        })}
      </div>
    </ExerciseCard>
  );
}
