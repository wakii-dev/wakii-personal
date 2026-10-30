// S3 three-way — trio 3 radio mỗi statement (§21.1). Legacy định nghĩa 5 chỗ
// (TFN/YNN/CORRECT_INCORRECT/T_F_NG/TRUE_FALSE_STATEMENTS — §21.4 #2) → 1
// renderer, preset chỉ đổi nhãn cột. Layout: wide = dòng (statement + 3 radio),
// hẹp = stacked (CSS grid responsive-first, không cần mobileVariant — cùng
// interaction).
import { RadioGroup } from '@wakii/ui-kit';

import type { ThreeWayPreset, ThreeWayQuestion, TriState } from '../schema/semantics';
import type { QuestionRendererProps } from '../registry';
import { stackStyle } from './shared';

/** Nhãn cột mặc định theo preset — `labels` trên question override. */
export const THREE_WAY_PRESET_LABELS: Record<
  ThreeWayPreset,
  { true: string; false: string; notGiven: string }
> = {
  'true-false-not-given': { true: 'True', false: 'False', notGiven: 'Not Given' },
  'yes-no-not-given': { true: 'Yes', false: 'No', notGiven: 'Not Given' },
  'correct-incorrect': { true: 'Đúng', false: 'Sai', notGiven: 'Không đề cập' },
  'true-not-true': { true: 'True', false: 'Not True', notGiven: 'Not Given' },
};

const TRIO_ORDER: TriState[] = ['true', 'false', 'not-given'];

export function ThreeWay({ question, value, onChange, disabled }: QuestionRendererProps) {
  const q = question as ThreeWayQuestion;
  const labels = q.labels ?? THREE_WAY_PRESET_LABELS[q.preset];
  const byStatement = new Map(
    (Array.isArray(value) ? value : [])
      .filter((a) => a && typeof a === 'object')
      .map((a) => [String((a as { statementId: unknown }).statementId), (a as { value: unknown }).value]),
  );

  function emit(next: Map<string, unknown>) {
    onChange(
      q.statements
        .filter((s) => next.has(s.id))
        .map((s) => ({ statementId: s.id, value: next.get(s.id) })),
    );
  }

  return (
    <div style={stackStyle}>
      {q.statements.map((st, i) => {
        const current = byStatement.get(st.id);
        return (
          <div
            key={st.id}
            style={{
              display: 'grid',
              gridTemplateColumns: 'minmax(240px, 1fr) auto',
              gap: '4px 16px',
              alignItems: 'center',
            }}
          >
            <span style={{ color: 'var(--wk-color-ink2, #3f3f46)' }}>
              {i + 1}. {st.text}
            </span>
            <RadioGroup
              aria-label={st.text}
              value={typeof current === 'string' ? current : undefined}
              disabled={disabled}
              onChange={(next) => {
                const map = new Map(byStatement);
                map.set(st.id, next as TriState);
                emit(map);
              }}
              options={TRIO_ORDER.map((value) => ({
                value,
                // TriState 'not-given' ↔ key labels.notGiven (schema labels shape)
                label: labels[value === 'not-given' ? 'notGiven' : value],
              }))}
            />
          </div>
        );
      })}
    </div>
  );
}
