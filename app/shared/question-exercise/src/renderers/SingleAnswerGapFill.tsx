// 42/55. single-answer-gap-fill — port doltech SingleAnswerGapFillPage
// (BlockItemSingleAnswerGapFillAnswer — grid rows minmax(130px,180px)/
// minmax(0,1fr) gap 32, ≥744 2 cột minmax(180px,196px)/1fr; WritingText
// Content: container padding 14px 16px radius 16 innerBorder 1px neutral20,
// input 600/18-24 placeholder "Nhập nội dung", ≥744 max-width 320;
// correct/incorrect variant green/red innerBorder green40/red40).
//
// Value contract (HOI-9): string — text đã nhập.
import type { ExerciseRendererProps } from '../registry';
import type { SingleAnswerGapFillQuestion } from '../types';
import { asText } from '../types';
import { colorsV2 } from '../../../dol-theme';
import { ExerciseCard, ExerciseHeading, ExerciseImage, useExerciseStyles } from './shared';

export function SingleAnswerGapFill({ question, value, onChange, disabled }: ExerciseRendererProps) {
  useExerciseStyles();
  const q = question as SingleAnswerGapFillQuestion;
  const text = asText(value);

  return (
    <ExerciseCard testId="single-answer-gap-fill-card">
      <ExerciseHeading title={q.title} hint={q.hint} />
      {/* BlockItemSingleAnswerGapFillAnswer — grid rows gap 32 paddingBottom 32 */}
      <div
        className="block-item-single-answer-gap-fill-answer"
        data-testid="sagf-answer"
        style={{
          display: 'grid',
          gridTemplateColumns: 'minmax(0, 1fr)',
          gridTemplateRows: 'minmax(130px, 180px) minmax(0, 1fr)',
          gap: 32,
          justifyContent: 'center',
          paddingBottom: 32,
        }}
      >
        {q.image ? <ExerciseImage src={q.image.path} alt={q.image.name} /> : null}
        {/* WritingTextContent — container innerBorder neutral20, input 600/18-24 */}
        <span
          className="writing-text-content wke-inner"
          data-testid="sagf-input"
          style={{ display: 'flex', alignItems: 'center', padding: '14px 16px', borderRadius: 16, maxWidth: 320 }}
        >
          <input
            data-testid="sagf-input-field"
            value={text}
            placeholder={q.placeholder ?? 'Nhập nội dung'}
            readOnly={disabled}
            onChange={(e) => onChange(e.target.value)}
            style={{
              fontFamily: 'Nunito, sans-serif',
              fontWeight: 600,
              fontSize: 18,
              lineHeight: '24px',
              border: 'none',
              outline: 'none',
              background: 'transparent',
              width: '100%',
              padding: 0,
              color: colorsV2.black100,
            }}
          />
        </span>
      </div>
    </ExerciseCard>
  );
}
