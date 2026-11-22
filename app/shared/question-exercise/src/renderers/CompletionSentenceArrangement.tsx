// 8/12. completion-sentence-arrangement — port doltech
// CompletionSentenceArrangementPage (question-pages/CompletionSentence
// ArrangementPage/components/BlockItemCompletionSentenceArrangementAnswer):
// grid ảnh + câu khuyết (ItemGapFillLine: TEXT word / BLANK =
// ExerciseTextBlankSelection có underline, blank đang chọn underline xanh,
// click chữ đã đặt để GỠ) + bank từ click-fill (WordOptionSelection —
// ExerciseWordButton, điền vào blank đang chọn rồi TỰ CHUYỂN blank kế tiếp).
// Grid: ≥744 2 cột `minmax(180px,196px) 1fr`, mobile 2 hàng.
//
// Value contract (HOI-9): ordered-ids — answerKey theo THỨ TỰ ĐIỀN
// (doltech userAnswers là mảng {blankKey, answerKey} push theo thứ tự;
// wakii v1 giữ riêng ordered ids — TODO blank-map khi engine cần).
import { useState } from 'react';

import type { CompletionSentenceArrangementQuestion } from '../types';
import { asOrderedIds } from '../types';
import type { ExerciseRendererProps } from '../registry';
import {
  ExerciseCard,
  ExerciseHeading,
  ExerciseImage,
  WordTile,
  useExerciseStyles,
} from './shared';
import { colorsV2 } from '../../../dol-theme';

export function CompletionSentenceArrangement({
  question,
  value,
  onChange,
  disabled,
}: ExerciseRendererProps) {
  useExerciseStyles();
  const q = question as CompletionSentenceArrangementQuestion;
  const answeredIds = asOrderedIds(value);
  const valueOf = new Map(q.options.map((o) => [o.key, o.value]));
  const blanks = q.words.filter((w) => w.type === 'BLANK');
  const blankKeys = blanks.map((b) => b.key);
  // ordered ids → gán blank theo thứ tự blank xuất hiện (sequential fill)
  const assigned = new Map<string, string>(); // blankKey → optionKey
  answeredIds.forEach((optionKey, i) => {
    if (blankKeys[i]) assigned.set(blankKeys[i], optionKey);
  });
  const usedOptions = new Set(answeredIds);
  const [selectedBlankKey, setSelectedBlankKey] = useState<string | undefined>(blankKeys[0]);

  const place = (optionKey: string) => {
    if (disabled || !selectedBlankKey || usedOptions.size >= blanks.length) return;
    if (assigned.get(selectedBlankKey)) return; // blank đã có — doltech auto chuyển
    const next = [...answeredIds, optionKey];
    onChange(next);
    // doltech: setSelectedBlankKey(notAnsweredBlanks[0]?.key)
    const answeredBlankKeys = new Set(
      next.map((_, i) => blankKeys[i]).filter(Boolean) as string[],
    );
    const nextBlank =
      blankKeys.find((k) => !answeredBlankKeys.has(k) && k !== selectedBlankKey)
      ?? blankKeys.find((k) => !answeredBlankKeys.has(k));
    setSelectedBlankKey(nextBlank);
  };
  const removeAtBlank = (blankKey: string) => {
    if (disabled) return;
    const index = blankKeys.indexOf(blankKey);
    if (index === -1 || index >= answeredIds.length) return;
    onChange(answeredIds.filter((_, i) => i !== index));
    setSelectedBlankKey(blankKey);
  };

  return (
    <ExerciseCard testId="completion-sentence-arrangement-card">
      <ExerciseHeading title={q.title} hint={q.hint} />
      <div
        className="completion-answer"
        style={{
          display: 'grid',
          gridTemplateRows: 'minmax(130px, 180px) minmax(0, 1fr)',
          gap: 24,
          paddingBottom: 32,
        }}
      >
        {q.image ? <ExerciseImage src={q.image.path} alt={q.image.name} /> : <span />}
        {/* ItemGapFillLine */}
        <div style={{ display: 'inline-block', lineHeight: '28px' }}>
          {q.words.map((word) => {
            if (word.type === 'PUNCTUATION') {
              return (
                <span
                  key={word.key}
                  style={{ display: 'inline-block', margin: '0 6px 8px 0', fontSize: 16, lineHeight: '24px', fontWeight: 500, color: colorsV2.neutral180 }}
                >
                  {word.value}
                </span>
              );
            }
            if (word.type === 'TEXT') {
              return (
                <span
                  key={word.key}
                  style={{ display: 'inline-block', margin: '0 6px 8px 0', fontSize: 16, lineHeight: '24px', fontWeight: 500, color: colorsV2.neutral180 }}
                >
                  {word.value}
                </span>
              );
            }
            const optionKey = assigned.get(word.key);
            const selected = selectedBlankKey === word.key && !disabled;
            return (
              <span
                key={word.key}
                data-testid={`csa-blank-${word.key}`}
                onClick={() => {
                  if (optionKey) removeAtBlank(word.key);
                  else if (!disabled) setSelectedBlankKey(word.key);
                }}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  padding: '0 4px 8px',
                  borderBottom: `2px solid ${selected ? colorsV2.blue100 : colorsV2.neutral60}`,
                  marginLeft: 6,
                  marginBottom: 8,
                  cursor: disabled ? 'default' : 'pointer',
                }}
              >
                {optionKey ? (
                  <WordTile text={valueOf.get(optionKey)} />
                ) : (
                  <span
                    style={{
                      display: 'inline-block',
                      minWidth: 64,
                      height: 24,
                    }}
                  />
                )}
              </span>
            );
          })}
        </div>
      </div>
      {/* WordOptionSelection */}
      <div
        className="word-option-selection"
        style={{ display: 'flex', justifyContent: 'center', flexWrap: 'wrap', gap: 8, paddingTop: 32 }}
      >
        {q.options.map((option) => (
          <WordTile
            key={option.key}
            testId={`csa-option-${option.key}`}
            text={option.value}
            empty={usedOptions.has(option.key)}
            disabled={disabled}
            onClick={() => place(option.key)}
          />
        ))}
      </div>
    </ExerciseCard>
  );
}
