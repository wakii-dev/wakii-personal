// S1 single-choice — doltech SingleAnswer (libs/domains/ielts-test/src/ui/
// questions/SingleAnswer/SingleAnswer.tsx) + QuestionItemSingleChoiceAnswerV2
// + QuestionRadio: card trắng radius 16 → option rows (grid max-content/1fr,
// radius 12, hover nền xám, selected nền tint) với circle radio 16px đặc accent.
// TFN/YNN (S3) legacy chính là SingleAnswer — ThreeWay renderer dùng cùng row.
import { useMediaQuery } from '@wakii/ui-kit';

import type { SingleChoiceQuestion } from '../schema/semantics';
import type { QuestionRendererProps } from '../registry';
import { MOBILE_QUERY } from './QuestionRenderer';
import { CircleRadio, OptionContent, OptionRow, QuestionCard, ensureStyles } from './shared';

export function SingleChoice({ question, value, onChange, disabled }: QuestionRendererProps) {
  ensureStyles();
  const q = question as SingleChoiceQuestion;
  const mobile = useMediaQuery(MOBILE_QUERY);
  const selected = Array.isArray(value) && typeof value[0] === 'string' ? value[0] : undefined;
  return (
    <QuestionCard mobile={mobile} testId="single-choice-card">
      <div role="radiogroup" aria-label={`Câu hỏi ${q.uuid}`} style={{ display: 'grid', rowGap: 4 }}>
        {q.options.map((opt) => {
          const isSel = selected === opt.key;
          return (
            <OptionRow
              key={opt.key}
              as="label"
              selected={isSel}
              disabled={disabled}
              onSelect={() => onChange([opt.key])}
              circle={
                <>
                  <input
                    type="radio"
                    name={q.uuid}
                    checked={isSel}
                    disabled={disabled}
                    onChange={() => onChange([opt.key])}
                    style={{ position: 'absolute', opacity: 0, width: 1, height: 1, margin: 0 }}
                  />
                  <CircleRadio selected={isSel} />
                </>
              }
            >
              <OptionContent content={opt.content} />
            </OptionRow>
          );
        })}
      </div>
    </QuestionCard>
  );
}
