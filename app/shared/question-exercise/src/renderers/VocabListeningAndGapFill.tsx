// 13/24. vocab-listening-and-gap-fill — port doltech VocabListeningAndGapFillPage
// (question-pages/VocabListeningAndGapFillPage/ListVocabListeningAndGapFillDoTest
// → data-entry question-preview BlockItemVocabListeningAndGapFillDoTest):
// danh sách mục (verticalSpace 32 → gap 32), mỗi mục horizontalSpace(12) →
// flex row gap 12: chip số (ExerciseOptionNumber 32×32) + loa mini giới hạn
// lượt nghe (ButtonSpeakerMiniWithLimit limit 2, hết lượt disabled) + câu hỏi
// (ExerciseText medium/18-24) + mũi tên → (blue100 24px) + ô điền
// (ExerciseFieldLineText — input min-width 64, margin-top -10px).
//
// Value contract (HOI-9): pairs-map — Record<itemKey, answer>.
import type { ExerciseRendererProps } from '../registry';
import type { VocabListeningAndGapFillQuestion } from '../types';
import { asPairsMap } from '../types';
import {
  ExerciseCard,
  ExerciseHeading,
  FieldLineInput,
  OrderChip,
  SpeakerMiniButton,
  useExerciseStyles,
} from './shared';
import { colorsV2 } from '../../../dol-theme';

export function VocabListeningAndGapFill({ question, value, onChange, disabled }: ExerciseRendererProps) {
  useExerciseStyles();
  const q = question as VocabListeningAndGapFillQuestion;
  const answers = asPairsMap(value);

  const emit = (itemKey: string, next: string) => {
    const trimmed = next.trim();
    const merged = { ...answers };
    if (trimmed === '') delete merged[itemKey];
    else merged[itemKey] = trimmed;
    onChange(merged);
  };

  return (
    <ExerciseCard testId="vocab-listening-and-gap-fill-card">
      <ExerciseHeading title={q.title} hint={q.hint} />
      {/* ListVocabListeningAndGapFillDoTest — verticalSpace(32) */}
      <div style={{ display: 'grid', gap: 32 }}>
        {q.items.map((item, index) => (
          // BlockItemVocabListeningAndGapFillDoTest — horizontalSpace(12)
          <div
            key={item.key}
            data-testid={`vlgf-item-${item.key}`}
            style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}
          >
            <OrderChip label={index + 1} />
            {item.audio ? <SpeakerMiniButton url={item.audio.url} limit={2} /> : null}
            <span style={{ ...textStyle, flex: '0 1 auto' }}>{item.prompt}</span>
            {/* IconSystemV2CourseArrowArrowLineRight 24 blue100 */}
            <span aria-hidden="true" style={{ fontSize: 24, lineHeight: 1, color: colorsV2.blue100 }}>
              →
            </span>
            {/* ExerciseFieldLineText — input min-width 64, margin-top -10px */}
            <span style={{ display: 'inline-block', marginTop: -10 }}>
              <FieldLineInput
                testId={`vlgf-blank-${item.key}`}
                value={answers[item.key] ?? ''}
                disabled={disabled}
                placeholder="…"
                onChange={(next) => emit(item.key, next)}
              />
            </span>
          </div>
        ))}
      </div>
    </ExerciseCard>
  );
}

const textStyle = {
  fontSize: 18,
  lineHeight: '24px',
  fontWeight: 500,
  color: colorsV2.neutral180,
} as const;
