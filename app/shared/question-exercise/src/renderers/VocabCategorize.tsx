// 43/55. vocab-categorize — port doltech VocabCategorizePage
// (BlockItemVocabCategorizeOptionPanelInline: hàng option 160×136 radius 12
// nền neutral10 cuộn ngang gap 8 padding-bottom 8, empty dashed neutral20
// radius 20 padding 24; CategoryPanelDraggable: card 344px cột ngang (≥960 2
// cột gap 16) — click CHỌN option → click category GÁN (doltech 2 state
// drag/click), bấm chip đã gán GỠ).
//
// Value contract (HOI-9): pairs-map — Record<optionKey, categoryId>
// (doltech userAnswers [{categoryId, answerKey}]; wakii key theo option).
import { useState } from 'react';

import type { ExerciseRendererProps } from '../registry';
import type { VocabCategorizeQuestion } from '../types';
import { asPairsMap } from '../types';
import { colorsV2 } from '../../../dol-theme';
import { ExerciseCard, ExerciseHeading, useExerciseStyles } from './shared';

const OPTION_WIDTH = 160;
const OPTION_HEIGHT = 136;

export function VocabCategorize({ question, value, onChange, disabled }: ExerciseRendererProps) {
  useExerciseStyles();
  const q = question as VocabCategorizeQuestion;
  const answers = asPairsMap(value); // optionKey → categoryId
  const [selectedOptionKey, setSelectedOptionKey] = useState<string | null>(null);

  const assign = (categoryKey: string) => {
    if (disabled || !selectedOptionKey) return;
    onChange({ ...answers, [selectedOptionKey]: categoryKey });
    setSelectedOptionKey(null);
  };
  const unassign = (optionKey: string) => {
    if (disabled) return;
    const next = { ...answers };
    delete next[optionKey];
    onChange(next);
  };
  const clickOption = (optionKey: string) => {
    if (disabled) return;
    if (answers[optionKey]) {
      unassign(optionKey);
      return;
    }
    // chọn/đổi lựa chọn (doltech selectedOptionKey)
    setSelectedOptionKey((current) => (current === optionKey ? null : optionKey));
  };

  return (
    <ExerciseCard testId="vocab-categorize-card">
      <ExerciseHeading title={q.title} hint={q.hint} />
      {/* BlockItemVocabCategorizeOptionPanelInline — hàng option cuộn ngang */}
      <div
        className="block-item-vocab-categorize-option-panel"
        data-testid="vocab-categorize-options"
        style={{
          display: 'grid',
          gridAutoFlow: 'column',
          gridAutoColumns: `${OPTION_WIDTH}px`,
          gridAutoRows: `${OPTION_HEIGHT}px`,
          gap: 8,
          paddingBottom: 8,
          overflowX: 'auto',
        }}
      >
        {q.options.map((option) => {
          const assigned = Boolean(answers[option.key]);
          const selected = selectedOptionKey === option.key;
          return (
            <div
              key={option.key}
              data-testid={`vocab-categorize-option-${option.key}`}
              role="button"
              aria-pressed={selected}
              onClick={() => clickOption(option.key)}
              style={{
                backgroundColor: colorsV2.neutral10,
                borderRadius: 12,
                padding: 8,
                cursor: disabled ? 'not-allowed' : 'pointer',
                display: 'grid',
                gridTemplateRows: 'minmax(0, 1fr) auto',
                gap: 8,
                outline: selected ? `2px solid ${colorsV2.blue100}` : undefined,
                opacity: assigned ? 0.5 : 1,
              }}
            >
              {option.image ? (
                <img
                  src={option.image.path}
                  alt={option.image.name ?? ''}
                  style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: 8 }}
                />
              ) : (
                <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 14, lineHeight: '20px', fontWeight: 600, color: colorsV2.neutral180 }}>
                  {option.value}
                </span>
              )}
              <span style={{ fontSize: 12, lineHeight: '20px', fontWeight: 600, color: colorsV2.neutral120, textAlign: 'center' }}>
                {option.value}
              </span>
            </div>
          );
        })}
      </div>
      {/* BlockItemVocabCategorizeCategoryPanelDraggable — card 344 gap 16 */}
      <div
        className="block-item-vocab-categorize-category-panel"
        data-testid="vocab-categorize-categories"
        style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 16 }}
      >
        {q.categories.map((category) => {
          const memberKeys = Object.keys(answers).filter((key) => answers[key] === category.key);
          const memberOf = (key: string) => memberKeys.includes(key);
          return (
            <div
              key={category.key}
              data-testid={`vocab-categorize-category-${category.key}`}
              onClick={() => assign(category.key)}
              style={{
                borderRadius: 16,
                border: `1px solid ${colorsV2.neutral20}`,
                padding: 16,
                display: 'grid',
                gap: 12,
                alignContent: 'start',
                cursor: selectedOptionKey && !disabled ? 'pointer' : 'default',
                minHeight: 120,
              }}
            >
              <span style={{ fontSize: 16, lineHeight: '24px', fontWeight: 700, color: colorsV2.neutral180 }}>
                {category.name}
              </span>
              <span style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                {memberKeys.length === 0 ? (
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      padding: 24,
                      border: `1px dashed ${colorsV2.neutral20}`,
                      borderRadius: 20,
                      fontSize: 14,
                      lineHeight: '20px',
                      color: colorsV2.neutral120,
                    }}
                  >
                    Kéo thả hoặc chọn từ để phân loại
                  </span>
                ) : (
                  q.options
                    .filter((option) => memberOf(option.key))
                    .map((option) => (
                      <span
                        key={option.key}
                        data-testid={`vocab-categorize-assigned-${option.key}`}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 6,
                          padding: '8px 12px',
                          backgroundColor: colorsV2.blue10,
                          color: colorsV2.blue100,
                          borderRadius: 12,
                          fontSize: 14,
                          lineHeight: '20px',
                          fontWeight: 600,
                        }}
                      >
                        {option.value}
                      </span>
                    ))
                )}
              </span>
            </div>
          );
        })}
      </div>
    </ExerciseCard>
  );
}
