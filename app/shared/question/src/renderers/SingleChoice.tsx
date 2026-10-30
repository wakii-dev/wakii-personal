// S1 single-choice — CircleText-style radio (§21.1) qua ui-kit RadioGroup.
// Legacy: SINGLE_ANSWER + 14 key IELTS/k12 khác (legacy-map: 64 key) — các
// shape "image-capable options" chỉ là content option giàu hơn, interaction 1.
import { RadioGroup } from '@wakii/ui-kit';

import type { SingleChoiceQuestion } from '../schema/semantics';
import type { QuestionRendererProps } from '../registry';
import { OptionContent } from './shared';

export function SingleChoice({ question, value, onChange, disabled }: QuestionRendererProps) {
  const q = question as SingleChoiceQuestion;
  const selected = Array.isArray(value) && typeof value[0] === 'string' ? value[0] : undefined;
  return (
    <RadioGroup
      aria-label={`Câu hỏi ${q.uuid}`}
      value={selected}
      disabled={disabled}
      onChange={(key) => onChange([key])}
      options={q.options.map((opt) => ({
        value: opt.key,
        label: <OptionContent content={opt.content} />,
      }))}
    />
  );
}
