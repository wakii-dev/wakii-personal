// 23/24. dictation-connection-and-relationship — port doltech
// DictationConnectionAndRelationshipPage (BlockItemDictationConnectionAnd
// RelationshipAudio — ExerciseMultiQuestionAudio + AnswerSelection):
// danh sách audio (label "Câu N" + 2 nút 40×40 thường/chậm 0.75x, divider
// neutral20) + option cards grid gap 12. doltech setUserAnswers theo
// choiceType: SINGLE → replace 1 phần tử; MULTIPLE → toggle (bấm lại gỡ).
//
// Value contract (HOI-9): ordered-ids — mảng optionKey đã chọn (SINGLE luôn
// length ≤ 1; MULTIPLE giữ thứ tự bấm).
import type { ExerciseRendererProps } from '../registry';
import type { DictationConnectionAndRelationshipQuestion } from '../types';
import { asOrderedIds } from '../types';
import {
  ExerciseCard,
  ExerciseHeading,
  MultiQuestionAudio,
  OptionCard,
  OptionCardText,
  useExerciseStyles,
} from './shared';

export function DictationConnectionAndRelationship({
  question,
  value,
  onChange,
  disabled,
}: ExerciseRendererProps) {
  useExerciseStyles();
  const q = question as DictationConnectionAndRelationshipQuestion;
  const selectedIds = asOrderedIds(value);
  const multiple = q.choiceType === 'multiple';

  const toggle = (optionKey: string) => {
    if (disabled) return;
    if (multiple) {
      // doltech MULTIPLE: bấm lại option đang chọn → gỡ khỏi danh sách
      onChange(
        selectedIds.includes(optionKey)
          ? selectedIds.filter((key) => key !== optionKey)
          : [...selectedIds, optionKey],
      );
      return;
    }
    onChange([optionKey]); // SINGLE — replace
  };

  return (
    <ExerciseCard testId="dictation-connection-and-relationship-card">
      <ExerciseHeading title={q.title} hint={q.hint} />
      {/* BlockItemDictationConnectionAndRelationshipAudio — padding 20px 0 */}
      {q.audios.length > 0 ? (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '20px 0' }}>
          <MultiQuestionAudio
            testId="dcar-multi-audio"
            audios={q.audios.map((audio, index) => ({
              label: `Câu ${index + 1}`,
              url: audio.url,
            }))}
          />
        </div>
      ) : null}
      {/* AnswerSelection — grid gap 12 */}
      <div
        className="block-item-dictation-connection-and-relationship-answer selection"
        data-testid="dcar-grid"
        style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 12 }}
      >
        {q.options.map((option, index) => {
          const isSelected = selectedIds.includes(option.key);
          return (
            <OptionCard
              key={option.key}
              testId={`dcar-option-${option.key}`}
              selected={isSelected}
              fill
              disabled={disabled}
              onClick={() => toggle(option.key)}
            >
              <OptionCardText no={index + 1} text={option.value} />
            </OptionCard>
          );
        })}
      </div>
    </ExerciseCard>
  );
}
