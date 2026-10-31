// 6/12. word-scramble — port doltech VocabWordScramblePage
// (question-pages/VocabWordScramblePage/components/BlockItemVocabWordScramble
// Answer): bank chữ (WordOptionSelection — ExerciseLetterButton, đã dùng =
// empty xám) + dãy ô chữ (WordGapFill — ExerciseLetterBlankSelect: TEXT mở
// sẵn filled-disabled, BLANK điền tuần tự vào ô trống ĐẦU TIÊN chưa có đáp
// án, click chữ đã đặt để GỠ). Bank: flex center wrap gap 8; dãy ô:
// padding 20px 16px 0.
//
// Value contract (HOI-9): string — thuật ngữ đã ghép (TEXT + đáp án blank
// theo thứ tự, PUNCTUATION giữ nguyên, join '').
import type { WordScrambleQuestion } from '../types';
import { asText } from '../types';
import type { ExerciseRendererProps } from '../registry';
import {
  ExerciseCard,
  ExerciseHeading,
  ExerciseImage,
  LetterBlank,
  LetterTile,
  useExerciseStyles,
} from './shared';
import { colorsV2 } from '../../../dol-theme';

export function WordScramble({ question, value, onChange, disabled }: ExerciseRendererProps) {
  useExerciseStyles();
  const q = question as WordScrambleQuestion;
  const assembled = asText(value);
  const valueOf = new Map(q.options.map((o) => [o.key, o.value]));

  // answers: các token đã đặt theo thứ tự blank (tách assembled — mỗi blank
  // đóng góp 1 token; TEXT/PUNCTUATION thuộc schema nên reconstruct được)
  const blanks = q.words.filter((w) => w.type === 'BLANK');
  const textParts = q.words
    .filter((w) => w.type !== 'BLANK')
    .map((w) => w.value)
    .join('');
  // assembled = textPrefix + token1 + textBetween + token2 ... — suy token bằng
  // cách strip các TEXT/PUNCTUATION theo thứ tự xuất hiện quanh blank.
  const tokens = splitAroundLiterals(assembled, q.words);
  // answeredKeys[i] = optionKey đã đặt vào blank thứ i (undefined = trống)
  const answeredKeys: Array<string | undefined> = blanks.map(() => undefined);
  {
    // token → optionKey (token khớp value option chưa dùng)
    const usedOptions = new Set<string>();
    blanks.forEach((_, i) => {
      const token = tokens[i] ?? '';
      const option = q.options.find((o) => o.value === token && !usedOptions.has(o.key));
      if (option) {
        usedOptions.add(option.key);
        answeredKeys[i] = option.key;
      }
    });
  }
  void textParts;

  const firstEmpty = answeredKeys.findIndex((k) => k === undefined);
  const usedOptionSet = new Set(answeredKeys.filter(Boolean) as string[]);

  const place = (optionKey: string) => {
    if (disabled || firstEmpty === -1 || usedOptionSet.has(optionKey)) return;
    answeredKeys[firstEmpty] = optionKey;
    onChange(joinAssembled(q.words, answeredKeys, valueOf));
  };
  const removeAt = (index: number) => {
    if (disabled || !answeredKeys[index]) return;
    answeredKeys[index] = undefined;
    onChange(joinAssembled(q.words, answeredKeys, valueOf));
  };

  return (
    <ExerciseCard testId="word-scramble-card">
      <ExerciseHeading title={q.title} hint={q.hint} />
      {q.image ? <ExerciseImage src={q.image.path} alt={q.image.name} /> : null}
      {/* WordOptionSelection — bank chữ */}
      <div
        className="word-option-selection"
        style={{ display: 'flex', justifyContent: 'center', flexWrap: 'wrap', gap: 8 }}
      >
        {q.options.map((option) => (
          <LetterTile
            key={option.key}
            testId={`scramble-option-${option.key}`}
            text={option.value}
            empty={usedOptionSet.has(option.key)}
            disabled={disabled || firstEmpty === -1}
            onClick={() => place(option.key)}
          />
        ))}
      </div>
      {/* WordGapFill — dãy ô chữ */}
      <div
        className="word-gap-fill"
        style={{
          display: 'flex',
          justifyContent: 'center',
          flexWrap: 'wrap',
          columnGap: 8,
          rowGap: 8,
          padding: '20px 16px 0',
        }}
      >
        {q.words.map((word) => {
          if (word.type === 'PUNCTUATION') {
            return (
              <span
                key={word.key}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  minWidth: 28,
                  fontSize: 24,
                  lineHeight: '32px',
                  fontWeight: 700,
                  color: colorsV2.neutral120,
                  textTransform: 'uppercase',
                }}
              >
                {word.value}
              </span>
            );
          }
          if (word.type === 'TEXT') {
            return (
              <span key={word.key}>
                <LetterTile text={word.value} filledDisabled />
              </span>
            );
          }
          const index = blanks.indexOf(word);
          const placedKey = answeredKeys[index];
          return (
            <LetterBlank
              key={word.key}
              testId={`scramble-blank-${word.key}`}
              text={placedKey ? valueOf.get(placedKey) : undefined}
              empty={!placedKey}
              selected={firstEmpty === index && !disabled}
              disabled={disabled}
              onRemove={() => removeAt(index)}
            />
          );
        })}
      </div>
    </ExerciseCard>
  );
}

/** assembled = join(word: TEXT/PUNCT value | blank → option value). */
function joinAssembled(
  words: WordScrambleQuestion['words'],
  answeredKeys: Array<string | undefined>,
  valueOf: Map<string, string>,
): string {
  let cursor = 0;
  return words
    .map((word) => {
      if (word.type === 'BLANK') {
        const key = answeredKeys[cursor++];
        return key ? (valueOf.get(key) ?? '') : '';
      }
      return word.value;
    })
    .join('');
}

/**
 * Tách assembled thành token-per-blank: đi theo đúng thứ tự build — consume
 * literal (TEXT/PUNCT) khi khớp tiền tố, mỗi blank lấy đúng `width` ký tự
 * (width = độ chữ đúng của blank, scramble blank là 1 chữ). Lưu ý: value là
 * string phẳng nên parse là heuristic — EMIT luôn đúng vì join từ trạng thái
 * click (xem contract note ở header).
 */
export function splitAroundLiterals(assembled: string, words: WordScrambleQuestion['words']): string[] {
  const tokens: string[] = [];
  let rest = assembled;
  for (const word of words) {
    if (word.type === 'BLANK') {
      const width = Math.max(1, (word.value ?? '').length);
      tokens.push(rest.slice(0, width));
      rest = rest.slice(width);
    } else if (rest.startsWith(word.value)) {
      rest = rest.slice(word.value.length);
    }
  }
  return tokens;
}
