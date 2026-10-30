// S2 multi-choice — doltech MultipleAnswer (libs/domains/ielts-test/src/ui/
// questions/MultipleAnswer/MultipleAnswer.tsx): cùng row với SingleAnswer,
// QuestionCheckbox thay radio. Cap `maxSelectedOptions` là SILENT NO-OP đúng
// multiple-answer-progress.store.setUserAnswers (click option mới khi đủ số =
// không đổi state, option KHÔNG bao giờ disabled) — khác v1 disable-at-cap.
import { useMediaQuery } from '@wakii/ui-kit';

import type { MultiChoiceQuestion } from '../schema/semantics';
import type { QuestionRendererProps } from '../registry';
import { MOBILE_QUERY } from './QuestionRenderer';
import { CircleCheckbox, OptionContent, OptionRow, QuestionCard, ensureStyles } from './shared';

export function MultiChoice({ question, value, onChange, disabled }: QuestionRendererProps) {
  ensureStyles();
  const q = question as MultiChoiceQuestion;
  const mobile = useMediaQuery(MOBILE_QUERY);
  const picked: string[] = Array.isArray(value) ? value.filter((k): k is string => typeof k === 'string') : [];
  const atCap = q.maxSelectedOptions !== undefined && picked.length >= q.maxSelectedOptions;
  return (
    <QuestionCard mobile={mobile} testId="multi-choice-card">
      <div role="group" aria-label={`Câu hỏi ${q.uuid}`} style={{ display: 'grid', rowGap: 4 }}>
        {q.options.map((opt) => {
          const checked = picked.includes(opt.key);
          return (
            <OptionRow
              key={opt.key}
              as="label"
              selected={checked}
              disabled={disabled}
              onSelect={() => {
                // Doltech progress model: selected → toggle off; đủ cap → no-op.
                if (checked) onChange(picked.filter((k) => k !== opt.key));
                else if (!atCap) onChange([...picked, opt.key]);
              }}
              circle={
                <>
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={disabled}
                    onChange={() => {
                      if (checked) onChange(picked.filter((k) => k !== opt.key));
                      else if (!atCap) onChange([...picked, opt.key]);
                    }}
                    style={{ position: 'absolute', opacity: 0, width: 1, height: 1, margin: 0 }}
                  />
                  <CircleCheckbox selected={checked} />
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
