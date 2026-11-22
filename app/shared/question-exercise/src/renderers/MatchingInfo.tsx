// 31/36. matching-info — port doltech MatchingInfoPage
// (BlockItemMatchingInfoAnswer theo answer.type TEXT/AUDIO/IMAGE):
//  - hàng chip option readonly ở đầu (ExerciseOptionLayout readonly — desktop);
//  - mỗi question: TEXT SHORT → hàng grid `176px 92px minmax(0,1fr)`
//    column-gap 48 (label | LineConnector | ExerciseFieldDropdownText);
//    LONG → label + dropdown full (block); AUDIO/IMAGE → chip tương ứng.
// setUserAnswers(questionKey, answerKey) — replace 1 đáp án mỗi question.
//
// Value contract (HOI-9): pairs-map — Record<questionKey, answerKey>.
import type { ExerciseRendererProps } from '../registry';
import type { MatchingInfoQuestion } from '../types';
import { asPairsMap } from '../types';
import { colorsV2 } from '../../../dol-theme';
import {
  ExerciseCard,
  ExerciseHeading,
  FieldDropdown,
  LineConnector,
  OptionCard,
  OptionCardText,
  OptionTextImageContent,
  SpeakIcon,
  useExerciseStyles,
} from './shared';

export function MatchingInfo({ question, value, onChange, disabled }: ExerciseRendererProps) {
  useExerciseStyles();
  const q = question as MatchingInfoQuestion;
  const answers = asPairsMap(value);

  return (
    <ExerciseCard testId="matching-info-card">
      <ExerciseHeading title={q.title} hint={q.hint} />
      {/* OptionSection — chip readonly gap 12 (desktop) */}
      <div
        className="matching-option-section"
        data-testid="matching-info-options"
        style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}
      >
        {q.options.map((option, index) => (
          <OptionCard key={option.key} testId={`matching-info-option-${option.key}`} style={{ flex: '1 1 200px' }}>
            {q.answerType === 'image' ? (
              <OptionTextImageContent
                image={option.image}
                no={index + 1}
                text={option.value}
                testId={`matching-info-option-content-${option.key}`}
              />
            ) : q.answerType === 'audio' ? (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '4px 0' }}>
                <SpeakIcon size={24} label={`Phát audio ${option.value}`} disabled={disabled} />
                <span style={{ fontSize: 16, lineHeight: '24px', fontWeight: 500, color: colorsV2.black100 }}>
                  {option.value}
                </span>
              </span>
            ) : (
              <OptionCardText no={index + 1} text={option.value} />
            )}
          </OptionCard>
        ))}
      </div>
      {/* AnswerSection — verticalSpace 24 */}
      <div
        className="matching-answer-section"
        data-testid="matching-info-questions"
        style={{ display: 'grid', gap: 24, paddingTop: 24 }}
      >
        {q.questions.map((item) => {
          const answerKey = answers[item.key];
          const short = q.textType !== 'long';
          return (
            <div
              key={item.key}
              className="option-text"
              data-testid={`matching-info-question-${item.key}`}
              style={
                short
                  ? {
                      display: 'grid',
                      gridTemplateColumns: '176px 92px minmax(0, 1fr)',
                      alignItems: 'center',
                      columnGap: 48,
                    }
                  : { display: 'grid', gap: 8 }
              }
            >
              <span style={{ fontSize: 16, lineHeight: '24px', fontWeight: 500, color: colorsV2.black100 }}>
                {item.value}
              </span>
              {short ? (
                <LineConnector
                  size={92}
                  color={answerKey ? colorsV2.blue100 : colorsV2.gray40}
                />
              ) : null}
              <FieldDropdown
                testId={`matching-info-dropdown-${item.key}`}
                options={q.options}
                value={answerKey}
                disabled={disabled}
                onChange={(next) => onChange({ ...answers, [item.key]: next })}
              />
            </div>
          );
        })}
      </div>
    </ExerciseCard>
  );
}
