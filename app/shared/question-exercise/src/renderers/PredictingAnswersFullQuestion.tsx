// 38/55. predicting-answers-full-question — port doltech
// PredictingAnswersFullQuestionPage (BlockItemPredictingAnswersFullQuestion
// Image — ảnh viền neutral20 radius 12 padding 12 + SectionHeader "Phần làm
// bài" bolder/16-20 neutral120 uppercase + info line blue100 (icon ℹ 16) +
// PredictFlowFullQuestionMatchingItem: chip tròn 28×28 neutral20/black70 →
// filled blue100 + LineConnector 60 + ExerciseFieldDropdownText +
// AnswerWordSuggestion: option đã dùng → EmptyBox medium/16-24, chưa →
// option card readonly).
//
// Value contract (HOI-9): pairs-map — Record<questionKey, optionKey>
// (doltech setUserAnswers(questionKey, answerKey)).
import type { ExerciseRendererProps } from '../registry';
import type { PredictingAnswersFullQuestionQuestion } from '../types';
import { asPairsMap } from '../types';
import { colorsV2 } from '../../../dol-theme';
import {
  ExerciseCard,
  ExerciseHeading,
  FieldDropdown,
  LineConnector,
  OptionCard,
  RoundNumberChip,
  textBolder16,
  textMedium16,
  textSemiBold18,
  useExerciseStyles,
} from './shared';

export function PredictingAnswersFullQuestion({
  question,
  value,
  onChange,
  disabled,
}: ExerciseRendererProps) {
  useExerciseStyles();
  const q = question as PredictingAnswersFullQuestionQuestion;
  const answers = asPairsMap(value);
  const usedOptionKeys = new Set(Object.values(answers));

  const setAnswer = (questionKey: string, optionKey: string) => {
    if (disabled) return;
    onChange({ ...answers, [questionKey]: optionKey });
  };

  return (
    <ExerciseCard testId="predicting-answers-full-question-card">
      <ExerciseHeading title={q.title} hint={q.hint} />
      {/* BlockItemPredictingAnswersFullQuestionImage */}
      {q.image ? (
        <div
          data-testid="paf-image"
          style={{
            border: `1px solid ${colorsV2.neutral20}`,
            borderRadius: 12,
            padding: 12,
            backgroundColor: colorsV2.white100,
          }}
        >
          <img src={q.image.path} alt={q.image.name ?? ''} style={{ width: '100%', height: 'auto' }} />
        </div>
      ) : null}
      <div data-testid="paf-answer" style={{ display: 'grid', gap: 24 }}>
        {/* SectionHeader — "Phần làm bài" + info line */}
        <div style={{ display: 'grid', gap: 4 }}>
          <span style={{ ...textBolder16, color: colorsV2.neutral120, textTransform: 'uppercase' }}>
            Phần làm bài
          </span>
          <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <span aria-hidden="true" style={{ color: colorsV2.blue100, fontSize: 16 }}>ℹ</span>
            <span style={{ ...textSemiBold18, color: colorsV2.blue100 }}>
              Click chọn đáp án phù hợp cho mỗi câu
            </span>
          </span>
        </div>
        {/* SectionAnswer — matching item per questionKey */}
        <div style={{ display: 'grid', gap: 16 }}>
          {q.questionKeys.map((item, index) => {
            const selectedKey = answers[item.key];
            return (
              <div
                key={item.key}
                data-testid={`paf-item-${item.key}`}
                className="predict-flow-full-question-matching-item"
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'auto 60px minmax(0, 1fr)',
                  alignItems: 'center',
                  columnGap: 20,
                }}
              >
                <RoundNumberChip label={index + 1} filled={Boolean(selectedKey)} />
                <LineConnector size={60} color={selectedKey ? colorsV2.blue100 : colorsV2.neutral40} />
                <FieldDropdown
                  testId={`paf-dropdown-${item.key}`}
                  options={q.options}
                  value={selectedKey}
                  disabled={disabled}
                  onChange={(optionKey) => setAnswer(item.key, optionKey)}
                />
              </div>
            );
          })}
        </div>
        {/* SectionAnswerSuggestion — "Đáp án gợi ý" (AnswerWordSuggestion) */}
        {q.showSuggestion ? (
          <div data-testid="paf-suggestion" style={{ display: 'grid', gap: 12 }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <span aria-hidden="true" style={{ color: colorsV2.blue100, fontSize: 16 }}>ℹ</span>
              <span style={{ ...textSemiBold18, color: colorsV2.blue100 }}>Đáp án gợi ý</span>
            </span>
            <div className="answer-word-suggestion" style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
              {q.options.map((option) =>
                usedOptionKeys.has(option.key) ? (
                  <span
                    key={option.key}
                    data-testid={`paf-suggestion-used-${option.key}`}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      padding: '12px 16px',
                      border: `1px dashed ${colorsV2.neutral20}`,
                      borderRadius: 12,
                      ...textMedium16,
                    }}
                  >
                    {option.value}
                  </span>
                ) : (
                  <OptionCard key={option.key} testId={`paf-suggestion-${option.key}`} disabled>
                    <span style={textMedium16}>{option.value}</span>
                  </OptionCard>
                ),
              )}
            </div>
          </div>
        ) : null}
      </div>
    </ExerciseCard>
  );
}
