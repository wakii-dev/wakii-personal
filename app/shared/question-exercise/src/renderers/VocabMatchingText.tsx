// 4/12. vocab-matching-text — port doltech VocabMatchingTextPage
// (question-pages/VocabMatchingTextPage/components/BlockItemVocabMatchingTextAnswer/
// MatchingAnswerSelection): 2 cột grid `repeat(2, minmax(0,1fr))` gap 16
// (20 @≥744), max-width 520 center; bấm 1 option (trái) + 1 match (phải) →
// chấm NGAY: đúng → khóa cặp (card disable như doltech currentAnswer branch)
// + onChange pairs map; sai → KHÔNG lưu (doltech chỉ setUserAnswers khi đúng),
// đánh dấu incorrect 800ms. Đánh số liên tục 1..N qua 2 cột (doltech
// circleText = options.length + correctOptionIndex + 1).
//
// Value contract (HOI-9): pairs-map — Record<optionKey, matchKey>.
import { useState, type ReactNode } from 'react';

import type { VocabMatchingQuestion } from '../types';
import { asPairsMap } from '../types';
import type { ExerciseRendererProps } from '../registry';
import {
  AudioPlayButton,
  ExerciseCard,
  ExerciseHeading,
  NumberChip,
  OptionCard,
  OptionCardText,
  useExerciseStyles,
} from './shared';

/** Base dùng chung vocab-matching-text / -audio (audio đổi content cột phải). */
export function VocabMatchingBase(
  props: ExerciseRendererProps & { renderMatchContent?: (matchNo: number, match: VocabMatchingQuestion['matches'][number]) => ReactNode },
) {
  const { question, value, onChange, disabled, renderMatchContent } = props;
  useExerciseStyles();
  const q = question as VocabMatchingQuestion;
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
      // Không có đáp án kèm theo (review data) — ghi nhận thẳng
      onChange({ ...answers, [optionKey]: matchKey });
    }
  };

  const clickOption = (optionKey: string) => {
    if (disabled || answers[optionKey]) return; // đã khóa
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
    <ExerciseCard testId="vocab-matching-card">
      <ExerciseHeading title={q.title} hint={q.hint} />
      <div
        className="matching-answer-selection"
        data-testid="vocab-matching-grid"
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
                testId={`match-option-${option.key}`}
                locked={locked}
                disabled={disabled}
                selected={picked.optionKey === option.key}
                status={wrong.optionKey === option.key ? 'incorrect' : 'default'}
                fill
                onClick={() => clickOption(option.key)}
              >
                <OptionCardText no={index + 1} text={option.value} />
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
                testId={`match-match-${match.key}`}
                locked={locked}
                disabled={disabled}
                selected={picked.matchKey === match.key}
                status={wrong.matchKey === match.key ? 'incorrect' : 'default'}
                fill
                onClick={() => clickMatch(match.key)}
              >
                {renderMatchContent ? (
                  renderMatchContent(no, match)
                ) : (
                  <OptionCardText no={no} text={match.value} />
                )}
              </OptionCard>
            );
          })}
        </div>
      </div>
    </ExerciseCard>
  );
}

/** Chip số + nút phát audio — doltech ExerciseOptionContentAudio. */
export function MatchAudioContent({ no, url }: { no: number; url?: string }) {
  return (
    <span
      style={{
        display: 'grid',
        gridTemplateColumns: 'auto minmax(0, 1fr)',
        alignItems: 'center',
        columnGap: 12,
      }}
    >
      <NumberChip label={no} />
      <AudioPlayButton url={url} label="Phát audio đáp án" />
    </span>
  );
}

/** 4/12. vocab-matching-text — cột phải là text. */
export function VocabMatchingText(props: ExerciseRendererProps) {
  return <VocabMatchingBase {...props} />;
}
