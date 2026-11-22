// 44/55. vocab-matching-image — port doltech VocabMatchingImagePage
// (MatchingAnswerDragDrop — dnd-kit kéo ảnh option vào vocab term; wakii dùng
// click-to-pair như vocab-matching-text batch 1: bấm 1 ảnh + 1 thuật ngữ = 1
// cặp — đúng khoá card disable như doltech currentAnswer branch, sai rung
// 800ms KHÔNG lưu). Cột trái = ảnh option, cột phải = thuật ngữ text.
//
// Value contract (HOI-9): pairs-map — Record<optionKey, matchKey>.
import { useState } from 'react';

import type { ExerciseRendererProps } from '../registry';
import type { VocabMatchingImageQuestion } from '../types';
import { asPairsMap } from '../types';
import {
  ExerciseCard,
  ExerciseHeading,
  NumberChip,
  OptionCard,
  useExerciseStyles,
} from './shared';

export function VocabMatchingImage({ question, value, onChange, disabled }: ExerciseRendererProps) {
  useExerciseStyles();
  const q = question as VocabMatchingImageQuestion;
  const answers = asPairsMap(value);
  const usedMatches = new Set(Object.values(answers));
  const [picked, setPicked] = useState<{ optionKey?: string; matchKey?: string }>({});
  const [wrong, setWrong] = useState<{ optionKey?: string; matchKey?: string }>({});

  const attempt = (optionKey?: string, matchKey?: string) => {
    if (disabled || !optionKey || !matchKey) return;
    if (q.correctPairs) {
      if (q.correctPairs[optionKey] === matchKey) {
        onChange({ ...answers, [optionKey]: matchKey });
      } else {
        // doltech: sai → shake 800ms, KHÔNG setUserAnswers
        setWrong({ optionKey, matchKey });
        window.setTimeout(() => setWrong({}), 800);
      }
    } else {
      onChange({ ...answers, [optionKey]: matchKey });
    }
  };

  const clickOption = (optionKey: string) => {
    if (disabled || answers[optionKey]) return;
    if (picked.matchKey) {
      attempt(optionKey, picked.matchKey);
      setPicked({});
    } else {
      setPicked({ optionKey });
    }
  };
  const clickMatch = (matchKey: string) => {
    if (disabled || usedMatches.has(matchKey)) return;
    if (picked.optionKey) {
      attempt(picked.optionKey, matchKey);
      setPicked({});
    } else {
      setPicked({ matchKey });
    }
  };

  return (
    <ExerciseCard testId="vocab-matching-image-card">
      <ExerciseHeading title={q.title} hint={q.hint} />
      {/* MatchingAnswerDragDrop (click-to-pair) — grid 2 cột gap 16 max 520 */}
      <div
        className="matching-answer-drag-drop"
        data-testid="vocab-matching-image-grid"
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
          alignItems: 'center',
          columnGap: 16,
          maxWidth: 520,
          margin: '0 auto',
        }}
      >
        <div style={{ display: 'grid', gap: 12 }}>
          {q.options.map((option, index) => {
            const locked = Boolean(answers[option.key]);
            return (
              <OptionCard
                key={option.key}
                testId={`vmi-option-${option.key}`}
                locked={locked}
                disabled={disabled}
                selected={picked.optionKey === option.key}
                status={wrong.optionKey === option.key ? 'incorrect' : 'default'}
                fill
                onClick={() => clickOption(option.key)}
              >
                <span
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'auto minmax(0, 1fr)',
                    alignItems: 'center',
                    columnGap: 12,
                  }}
                >
                  <NumberChip label={index + 1} />
                  <img
                    src={option.image.path}
                    alt={option.image.name ?? ''}
                    style={{ width: '100%', maxHeight: 120, objectFit: 'cover', borderRadius: 8 }}
                  />
                </span>
              </OptionCard>
            );
          })}
        </div>
        <div style={{ display: 'grid', gap: 12 }}>
          {q.matches.map((match, index) => {
            const locked = usedMatches.has(match.key);
            const no = q.options.length + index + 1;
            return (
              <OptionCard
                key={match.key}
                testId={`vmi-match-${match.key}`}
                locked={locked}
                disabled={disabled}
                selected={picked.matchKey === match.key}
                status={wrong.matchKey === match.key ? 'incorrect' : 'default'}
                fill
                onClick={() => clickMatch(match.key)}
              >
                <span
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'auto minmax(0, 1fr)',
                    alignItems: 'center',
                    columnGap: 12,
                  }}
                >
                  <NumberChip label={no} />
                  <span style={{ fontSize: 18, lineHeight: '24px', fontWeight: 600, textAlign: 'center' }}>
                    {match.value}
                  </span>
                </span>
              </OptionCard>
            );
          })}
        </div>
      </div>
    </ExerciseCard>
  );
}
