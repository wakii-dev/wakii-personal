// 41/55. simplify-sentence-main-idea — port doltech
// SimplifySentenceMainIdeaPage (MainIdeaAnswerSheet + MainIdeaWordSelection —
// như dictation-sentence-main-idea batch 2 nhưng KHÔNG audio/avatar):
//  - AnswerSheet: giấy kẻ dòng (rowHeight 54 spacing 16) + TỪNG word non-PUNCT
//    là 1 ô: đã điền → ExerciseWordButton (click GỠ), chưa → EmptyBox (width =
//    textWidth + 2×20, height 48); PUNCT → text medium/18-24 neutral180.
//  - WordSelection: bank WordButton center wrap gap 8 (guard số từ).
//
// doltech: options.key TRÙNG words.key → Value contract (HOI-9): ordered-ids.
import type { ExerciseRendererProps } from '../registry';
import type { SimplifySentenceMainIdeaQuestion } from '../types';
import { asOrderedIds } from '../types';
import { colorsV2 } from '../../../dol-theme';
import {
  AnswerLinePaper,
  EmptyWordBox,
  ExerciseCard,
  ExerciseHeading,
  WordButton,
  approxTextWidth18,
  useExerciseStyles,
} from './shared';

export function SimplifySentenceMainIdea({
  question,
  value,
  onChange,
  disabled,
}: ExerciseRendererProps) {
  useExerciseStyles();
  const q = question as SimplifySentenceMainIdeaQuestion;
  const filledKeys = asOrderedIds(value);
  const valueOf = new Map(q.options.map((option) => [option.key, option.value]));
  const fillableWords = q.words.filter((word) => word.type !== 'PUNCTUATION');
  const usedOptions = new Set(filledKeys);

  const place = (optionKey: string) => {
    if (disabled || usedOptions.has(optionKey)) return;
    if (filledKeys.length >= fillableWords.length) return; // doltech guard
    onChange([...filledKeys, optionKey]);
  };
  const removeAt = (wordKey: string) => {
    if (disabled || !filledKeys.includes(wordKey)) return;
    onChange(filledKeys.filter((key) => key !== wordKey));
  };

  return (
    <ExerciseCard testId="simplify-sentence-main-idea-card">
      <ExerciseHeading title={q.title} hint={q.hint} />
      <div style={{ display: 'grid', gap: 40 }}>
        {/* MainIdeaAnswerSheet — giấy kẻ dòng rowHeight 54 spacing 16 */}
        <div className="main-idea-answer-sheet" style={{ position: 'relative' }}>
          <AnswerLinePaper rowHeight={54} rowSpacing={16} />
          <div
            className="main-idea-answer-list"
            style={{
              position: 'relative',
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'flex-end',
              columnGap: 16,
              rowGap: 8,
            }}
          >
            {q.words.map((word) => {
              if (word.type === 'PUNCTUATION') {
                return (
                  <span
                    key={word.key}
                    className="main-idea-answer"
                    style={{ paddingBottom: 6, fontSize: 18, lineHeight: '24px', fontWeight: 500, color: colorsV2.neutral180 }}
                  >
                    {word.value}
                  </span>
                );
              }
              const filled = filledKeys.includes(word.key);
              return (
                <span key={word.key} className="main-idea-answer" style={{ paddingBottom: 6 }}>
                  {filled ? (
                    <WordButton
                      testId={`ssmi-filled-${word.key}`}
                      text={valueOf.get(word.key) ?? word.value}
                      onClick={() => removeAt(word.key)}
                    />
                  ) : (
                    <EmptyWordBox
                      testId={`ssmi-empty-${word.key}`}
                      width={approxTextWidth18(valueOf.get(word.key) ?? word.value)}
                    />
                  )}
                </span>
              );
            })}
          </div>
        </div>
        {/* MainIdeaWordSelection — bank center wrap gap 8 */}
        <div className="main-idea-word-selection" style={{ display: 'flex', justifyContent: 'center', flexWrap: 'wrap', gap: 8 }}>
          {q.options.map((option) => (
            <WordButton
              key={option.key}
              testId={`ssmi-option-${option.key}`}
              text={option.value}
              empty={usedOptions.has(option.key)}
              disabled={disabled || filledKeys.length >= fillableWords.length}
              onClick={() => place(option.key)}
            />
          ))}
        </div>
      </div>
    </ExerciseCard>
  );
}
