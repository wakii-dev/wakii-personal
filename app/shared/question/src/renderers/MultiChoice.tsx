// S2 multi-choice — checkbox, chặn quá maxSelectedOptions (schema đã validate
// phía payload; renderer chặn luôn phía UI). Legacy: MULTIPLE_ANSWER + K12/HSA.
import { Checkbox } from '@wakii/ui-kit';

import type { MultiChoiceQuestion } from '../schema/semantics';
import type { QuestionRendererProps } from '../registry';
import { optionRowStyle, OptionContent, stackStyle } from './shared';

export function MultiChoice({ question, value, onChange, disabled }: QuestionRendererProps) {
  const q = question as MultiChoiceQuestion;
  const picked: string[] = Array.isArray(value) ? value.filter((k): k is string => typeof k === 'string') : [];
  const atCap = q.maxSelectedOptions !== undefined && picked.length >= q.maxSelectedOptions;
  return (
    <div role="group" aria-label={`Câu hỏi ${q.uuid}`} style={stackStyle}>
      {q.maxSelectedOptions !== undefined && (
        <span style={{ fontSize: 12, color: 'var(--wk-color-ink3, #71717a)' }}>
          Chọn tối đa {q.maxSelectedOptions} đáp án
        </span>
      )}
      {q.options.map((opt) => {
        const checked = picked.includes(opt.key);
        return (
          <label key={opt.key} style={{ ...optionRowStyle, cursor: disabled ? 'default' : 'pointer' }}>
            <Checkbox
              checked={checked}
              disabled={disabled || (!checked && atCap)}
              onChange={(next) =>
                onChange(next ? [...picked, opt.key] : picked.filter((k) => k !== opt.key))
              }
            />
            <OptionContent content={opt.content} />
          </label>
        );
      })}
    </div>
  );
}
