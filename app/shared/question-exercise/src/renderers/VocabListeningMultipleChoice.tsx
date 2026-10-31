// 15/24. vocab-listening-multiple-choice — port doltech
// VocabListeningMultipleChoicePage (BlockItemVocabListeningMultipleChoiceAudio
// — AudioButtonBlue 92px + AnswerSelection): grid 1 cột
// `minmax(320px, max-content)` justify center gap 12 (rule ≥744 — responsive-
// first giữ cột desktop); option card ExerciseOptionLayout selected + fill,
// content ExerciseOptionContentTextNumber (chip số + text).
// doltech progress setUserAnswers REPLACE → chọn 1 (bấm option khác đổi lựa
// chọn); selected lại chính nó vẫn giữ (replace cùng key).
//
// Value contract (HOI-9): string — optionKey đã chọn.
import type { ExerciseRendererProps } from '../registry';
import type { VocabListeningMultipleChoiceQuestion } from '../types';
import { asText } from '../types';
import {
  AudioButtonBlue,
  ExerciseCard,
  ExerciseHeading,
  OptionCard,
  OptionCardText,
  useExerciseStyles,
} from './shared';

export function VocabListeningMultipleChoice({ question, value, onChange, disabled }: ExerciseRendererProps) {
  useExerciseStyles();
  const q = question as VocabListeningMultipleChoiceQuestion;
  const selected = asText(value);

  return (
    <ExerciseCard testId="vocab-listening-multiple-choice-card">
      <ExerciseHeading title={q.title} hint={q.hint} />
      {q.audio ? (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <AudioButtonBlue size="92px" url={q.audio.url} label="Phát audio" />
        </div>
      ) : null}
      {/* AnswerSelection — grid minmax(320px, max-content) gap 12 */}
      <div
        className="block-item-vocab-listening-multiple-choice-answer selection"
        data-testid="vocab-listening-mc-grid"
        style={{
          display: 'grid',
          gridTemplateColumns: 'minmax(320px, max-content)',
          justifyContent: 'center',
          gap: 12,
        }}
      >
        {q.options.map((option, index) => {
          const isSelected = selected === option.key;
          return (
            <OptionCard
              key={option.key}
              testId={`vlmc-option-${option.key}`}
              selected={isSelected}
              fill
              disabled={disabled}
              onClick={() => onChange(option.key)}
            >
              <OptionCardText no={index + 1} text={option.value} />
            </OptionCard>
          );
        })}
      </div>
    </ExerciseCard>
  );
}
