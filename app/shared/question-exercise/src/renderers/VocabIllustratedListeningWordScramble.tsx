// 18/24. vocab-illustrated-listening-word-scramble — port doltech
// VocabIllustratedListeningWordScramblePage (ImageLargeWithAudio +
// BlockItemVocabIllustratedListeningWordScrambleAnswer → WordOptionSelection +
// WordGapFill): bank chữ (ExerciseLetterButton — click điền vào blank CHƯA
// điền ĐẦU TIÊN, đã dùng = empty; guard số đáp án < tổng blank) + dãy ô
// (WordGapFill: PUNCT text bolder/24-32 neutral120 uppercase, TEXT
// filled-disabled, BLANK LetterBlankSelect — click chữ đã đặt để GỠ, blank
// CHƯA điền ĐẦU TIÊN đang selected).
//
// Value contract (HOI-9): pairs-map — Record<blankKey, optionKey> (doltech
// userAnswers [{blankKey, answerKey, answerValue}] — gỡ từng blank độc lập).
import type { ExerciseRendererProps } from '../registry';
import type { VocabIllustratedListeningWordScrambleQuestion } from '../types';
import { asPairsMap } from '../types';
import {
  ExerciseCard,
  ExerciseHeading,
  ImageLargeWithAudio,
  LetterBlank,
  LetterTile,
  useExerciseStyles,
} from './shared';
import { colorsV2 } from '../../../dol-theme';

export function VocabIllustratedListeningWordScramble({
  question,
  value,
  onChange,
  disabled,
}: ExerciseRendererProps) {
  useExerciseStyles();
  const q = question as VocabIllustratedListeningWordScrambleQuestion;
  const answers = asPairsMap(value);
  const valueOf = new Map(q.options.map((o) => [o.key, o.value]));
  const blanks = q.scrambleWords.filter((w) => w.type === 'BLANK');
  const firstUnanswered = blanks.findIndex((blank) => !answers[blank.key]);
  const usedOptions = new Set(Object.values(answers));

  const place = (optionKey: string) => {
    if (disabled || firstUnanswered === -1) return;
    if (Object.values(answers).length >= blanks.length) return; // doltech guard
    if (usedOptions.has(optionKey)) return;
    onChange({ ...answers, [blanks[firstUnanswered].key]: optionKey });
  };
  const removeAtBlank = (blankKey: string) => {
    if (disabled || !answers[blankKey]) return;
    const next = { ...answers };
    delete next[blankKey];
    onChange(next);
  };

  return (
    <ExerciseCard testId="vocab-illustrated-listening-word-scramble-card">
      <ExerciseHeading title={q.title} hint={q.hint} />
      <ImageLargeWithAudio
        testId="vilws-image-audio"
        image={q.image}
        audio={q.audio}
        audioEnabled={q.audioEnabled ?? true}
      />
      {/* WordOptionSelection — bank chữ */}
      <div
        className="word-option-selection"
        style={{ display: 'flex', justifyContent: 'center', flexWrap: 'wrap', gap: 8 }}
      >
        {q.options.map((option) => (
          <LetterTile
            key={option.key}
            testId={`vilws-option-${option.key}`}
            text={option.value}
            empty={usedOptions.has(option.key)}
            disabled={disabled || firstUnanswered === -1}
            onClick={() => place(option.key)}
          />
        ))}
      </div>
      {/* WordGapFill — dãy ô padding 20px 16px 0 */}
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
        {q.scrambleWords.map((word) => {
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
                  fontWeight: 800,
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
          const placedKey = answers[word.key];
          const blankIndex = blanks.findIndex((blank) => blank.key === word.key);
          return (
            <LetterBlank
              key={word.key}
              testId={`vilws-blank-${word.key}`}
              text={placedKey ? valueOf.get(placedKey) : undefined}
              empty={!placedKey}
              selected={blankIndex === firstUnanswered && !disabled}
              disabled={disabled}
              onRemove={() => removeAtBlank(word.key)}
            />
          );
        })}
      </div>
    </ExerciseCard>
  );
}
