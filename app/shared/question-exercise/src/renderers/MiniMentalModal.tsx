// 32/36. mini-mental-modal — port doltech MiniMentalModalPage
// (Intro BlockContentMiniMentalModalIntro — ExerciseH1 + IntroCategoryItem
// grid 3 cột ≥744 gap 28: tag blue10 radius 16 + image max-height 200 radius
// 16 → Test BlockContentMiniMentalModalTest per question: layout grid
// `minmax(0,360px) minmax(320px,1fr)` gap 40 (≥744) — cột trái
// BlockItemMiniMentalModalQuestion (H1 "Chọn N đáp án phù hợp với {category}"
// + image + ProcessTag count/total), cột phải BlockItemMiniMentalModalAnswer
// grid 2 cột columnGap 20 rowGap 8 (TOGGLE correct+confusion trộn)).
// wakii: intro + step per question NỘI BỘ renderer (mock engine flow — nút
// "Tiếp tục" advance; chưa có bước chấm submitted — branch engine).
//
// Value contract (HOI-9): pairs-map — Record<`${questionId}:${optionKey}`,
// optionKey> — TOGGLE thêm/bớt entry (doltech setAnswers(key) toggle answers).
import { useMemo, useState } from 'react';

import type { ExerciseRendererProps } from '../registry';
import type { MiniMentalModalQuestion, MiniMentalModalQuestionItem } from '../types';
import { asPairsMap } from '../types';
import { colorsV2 } from '../../../dol-theme';
import {
  ExerciseCard,
  ExerciseHeading,
  OptionCard,
  OptionCardText,
  ProcessTag,
  listeningSelectionKey,
  useExerciseStyles,
} from './shared';

/** Intro H1 mặc định — doltech BlockContentMiniMentalModalIntro ExerciseH1. */
const DEFAULT_INTRO =
  'Trong bài tập này hãy cùng DOL phân loại các đáp án vào các nhóm phù hợp bên dưới nhé!';

/** Đếm đáp án đã chọn của 1 câu (doltech totalAnswers). */
function countAnswers(selections: Record<string, string>, questionId: string): number {
  return Object.keys(selections).filter((key) => key.startsWith(`${questionId}:`)).length;
}

export function MiniMentalModal({ question, value, onChange, disabled }: ExerciseRendererProps) {
  useExerciseStyles();
  const q = question as MiniMentalModalQuestion;
  const selections = asPairsMap(value);
  const [started, setStarted] = useState(false);
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);

  const current = q.questions[currentQuestionIndex];
  const options = useMemo(() => {
    if (!current) return [];
    return [...current.correctAnswers, ...(current.confusionAnswers ?? [])];
  }, [current]);

  const toggle = (item: MiniMentalModalQuestionItem, optionKey: string) => {
    if (disabled) return;
    const cellKey = listeningSelectionKey(item.id, optionKey);
    const next = { ...selections };
    if (next[cellKey]) delete next[cellKey];
    else next[cellKey] = optionKey;
    onChange(next);
  };

  if (!started) {
    // BlockContentMiniMentalModalIntro — ExerciseH1 + IntroCategoryItem grid
    return (
      <ExerciseCard testId="mini-mental-modal-intro">
        <div
          style={{
            fontSize: 32,
            lineHeight: '48px',
            fontWeight: 800,
            color: colorsV2.neutral180,
          }}
        >
          {q.introText ?? DEFAULT_INTRO}
        </div>
        <div
          data-testid="mini-mental-categories"
          style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 28, paddingTop: 40 }}
        >
          {q.questions.map((item) => (
            <div
              key={item.id}
              className="result-item-with-answer"
              data-testid={`mini-mental-modal-intro-${item.id}`}
              style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 20 }}
            >
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  padding: '8px 14px',
                  backgroundColor: colorsV2.blue10,
                  color: colorsV2.blue100,
                  borderRadius: 16,
                  fontSize: 20,
                  lineHeight: '28px',
                  fontWeight: 600,
                }}
              >
                {item.categoryName}
              </span>
              {item.image ? (
                <img
                  src={item.image.path}
                  alt={item.image.name ?? ''}
                  style={{ maxWidth: '100%', maxHeight: 200, objectFit: 'contain', borderRadius: 16 }}
                />
              ) : null}
            </div>
          ))}
        </div>
        <button
          type="button"
          data-testid="mini-mental-modal-continue"
          onClick={() => setStarted(true)}
          style={{
            alignSelf: 'flex-end',
            padding: '12px 24px',
            backgroundColor: colorsV2.blue100,
            color: colorsV2.white100,
            border: 'none',
            borderRadius: 12,
            fontSize: 18,
            lineHeight: '24px',
            fontWeight: 700,
            cursor: 'pointer',
          }}
        >
          Tiếp tục
        </button>
      </ExerciseCard>
    );
  }

  if (!current) return null;

  // BlockContentMiniMentalModalTest — question column + answer column
  const total = current.correctAnswers.length;
  const count = countAnswers(selections, current.id);
  const status: 'empty' | 'in-progress' | 'completed' | 'over' =
    count === 0 ? 'empty' : count > total ? 'over' : count === total ? 'completed' : 'in-progress';
  const isLast = currentQuestionIndex === q.questions.length - 1;

  return (
    <ExerciseCard testId="mini-mental-modal-test">
      <ExerciseHeading title={q.title} hint={q.hint} />
      <div
        className="exercise-layout-page-body-question-content-mini-mental-modal"
        style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 360px) minmax(320px, 1fr)', gap: 40 }}
      >
        {/* BlockItemMiniMentalModalQuestion */}
        <div
          className="block-item-mini-mental-modal-question"
          style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 32, paddingRight: 40 }}
        >
          <div style={{ fontSize: 32, lineHeight: '48px', fontWeight: 800, color: colorsV2.neutral180 }}>
            Chọn {total} đáp án phù hợp với {current.categoryName}
          </div>
          {current.image ? (
            <img
              src={current.image.path}
              alt={current.image.name ?? ''}
              style={{ maxWidth: '100%', maxHeight: 200, objectFit: 'contain', borderRadius: 16 }}
            />
          ) : null}
          <ProcessTag
            testId="mini-mental-modal-process-tag"
            status={status}
            count={count}
            total={total}
          />
        </div>
        {/* BlockItemMiniMentalModalAnswer — grid 2 cột columnGap 20 rowGap 8 */}
        <div
          className="block-item-mini-mental-modal-answer"
          data-testid="mini-mental-modal-answers"
          style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center' }}
        >
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', columnGap: 20, rowGap: 8 }}>
            {options.map((option, index) => {
              const cellKey = listeningSelectionKey(current.id, option.key);
              const isSelected = Boolean(selections[cellKey]);
              return (
                <OptionCard
                  key={option.key}
                  testId={`mini-mental-modal-option-${option.key}`}
                  selected={isSelected}
                  fill
                  disabled={disabled}
                  onClick={() => toggle(current, option.key)}
                >
                  <OptionCardText no={index + 1} text={option.value} />
                </OptionCard>
              );
            })}
          </div>
          {/* Footer điều hướng — mock engine (doltech MiniMentalModalFooter check/next) */}
          <div style={{ display: 'flex', justifyContent: 'flex-end', paddingTop: 16 }}>
            <button
              type="button"
              data-testid="mini-mental-modal-next"
              disabled={count === 0}
              onClick={() => {
                if (isLast) {
                  setStarted(false);
                  setCurrentQuestionIndex(0);
                  return;
                }
                setCurrentQuestionIndex((i) => i + 1);
              }}
              style={{
                padding: '12px 24px',
                backgroundColor: count === 0 ? colorsV2.neutral10 : colorsV2.blue100,
                color: count === 0 ? colorsV2.neutral120 : colorsV2.white100,
                border: 'none',
                borderRadius: 12,
                fontSize: 18,
                lineHeight: '24px',
                fontWeight: 700,
                cursor: count === 0 ? 'not-allowed' : 'pointer',
              }}
            >
              {isLast ? 'Hoàn thành' : 'Tiếp tục'}
            </button>
          </div>
        </div>
      </div>
    </ExerciseCard>
  );
}
