// 2/12. dictation-with-arrangement — port doltech DictationWithArrangementPage
// (question-pages/DictationWithArrangementPage/components/
// BlockItemDictationWithArrangementAnswer): AnswerSheet (dòng kẻ + ô trống
// width theo từ đúng, click từ đã đặt để GỠ) + WordSelection (bank từ trộn,
// click ĐIỀN vào ô trống kế tiếp — InteractionTypeArrangement). Ô trống:
// EmptyBox height 40 radius 8 (+bordered gray40 khi submitted).
//
// Value contract (HOI-9): ordered-ids — mảng option key theo thứ tự đặt.
import type { DictationWithArrangementQuestion } from '../types';
import { asOrderedIds } from '../types';
import type { ExerciseRendererProps } from '../registry';
import {
  AnswerLinePaper,
  AudioPlayButton,
  ExerciseCard,
  ExerciseHeading,
  WordTile,
  textMedium16,
  useExerciseStyles,
} from './shared';
import { colorsV2 } from '../../../dol-theme';
import { approxTextWidth } from './Dictation';

export function DictationWithArrangement({ question, value, onChange, disabled }: ExerciseRendererProps) {
  useExerciseStyles();
  const q = question as DictationWithArrangementQuestion;
  const answers = asOrderedIds(value);
  const valueOf = new Map(q.options.map((o) => [o.key, o.value]));
  // Số ô trống = word không phải PUNCTUATION (doltech wordsWithoutPunctuation)
  const slots = q.script.filter((w) => w.type !== 'PUNCTUATION');
  const full = answers.length >= slots.length;

  const place = (optionKey: string) => {
    if (disabled || full || answers.includes(optionKey)) return;
    onChange([...answers, optionKey]);
  };
  const removeAt = (index: number) => {
    if (disabled) return;
    onChange(answers.filter((_, i) => i !== index));
  };

  // slot ordinal chỉ tăng khi word là ô trống — map index answers ↔ slot
  let slotOrdinal = 0;
  return (
    <ExerciseCard testId="dictation-with-arrangement-card">
      <ExerciseHeading title={q.title} hint={q.hint} />
      {q.audio ? (
        <AudioPlayButton url={q.audio.url} label="Phát audio bài nghe" size="heading" disabled={disabled} />
      ) : null}
      {/* ArrangementAnswerSheet */}
      <div className="arrangement-answer-sheet" style={{ position: 'relative', display: 'grid', gap: 32 }}>
        <div
          className="arrangement-answer-list"
          style={{
            position: 'relative',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'flex-end',
            columnGap: 8,
            rowGap: 16,
          }}
        >
          <AnswerLinePaper rowHeight={46} rowSpacing={16} />
          {q.script.map((word) => {
            if (word.type === 'PUNCTUATION') {
              return (
                <span key={word.key} style={{ ...textMedium16, paddingBottom: 6, position: 'relative' }}>
                  {word.value}
                </span>
              );
            }
            const index = slotOrdinal++;
            const placed = answers[index];
            return (
              <span key={word.key} style={{ paddingBottom: 6, position: 'relative' }}>
                {placed ? (
                  <WordTile
                    testId={`dwa-placed-${index}`}
                    text={valueOf.get(placed)}
                    onClick={() => removeAt(index)}
                  />
                ) : (
                  <span
                    data-testid={`dwa-empty-${index}`}
                    style={{
                      display: 'inline-block',
                      width: approxTextWidth(word.value) + 24, // +HORIZONTAL_PADDING*2
                      height: 40,
                      border: `1px solid ${colorsV2.gray40}`,
                      boxSizing: 'border-box',
                      borderRadius: 8,
                    }}
                  />
                )}
              </span>
            );
          })}
        </div>
        {/* ArrangementWordSelection — bank từ trộn */}
        <div
          className="arrangement-word-selection"
          style={{ display: 'flex', justifyContent: 'center', flexWrap: 'wrap', gap: 8 }}
        >
          {q.options.map((option) => (
            <WordTile
              key={option.key}
              testId={`dwa-option-${option.key}`}
              text={option.value}
              empty={answers.includes(option.key)}
              onClick={() => place(option.key)}
            />
          ))}
        </div>
      </div>
    </ExerciseCard>
  );
}
