// S3 three-way — doltech TFNAnswer/YNNAnswer (libs/modules/src/lib/student-do-
// test-questions/TFNAnswer.tsx) = styled(SingleAnswer): options True/False/Not
// Given là 3 radio rows doltech — MỖI statement 1 block "đề + 3 row". Preset
// chỉ đổi nhãn; thứ tự cột true→false→not-given giữ nguyên TRIO_ORDER.
import { useMediaQuery } from '@wakii/ui-kit';

import type { ThreeWayPreset, ThreeWayQuestion, TriState } from '../schema/semantics';
import type { QuestionRendererProps } from '../registry';
import { MOBILE_QUERY } from './QuestionRenderer';
import { CircleRadio, OptionRow, QuestionCard, QuestionNo, ensureStyles, stackStyle, text14 } from './shared';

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

export const TRIO_ORDER: TriState[] = ['true', 'false', 'not-given'];

export function ThreeWay({ question, value, onChange, disabled }: QuestionRendererProps) {
  ensureStyles();
  const q = question as ThreeWayQuestion;
  const mobile = useMediaQuery(MOBILE_QUERY);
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
    <QuestionCard mobile={mobile} testId="three-way-card">
      {q.statements.map((st, i) => {
        const current = byStatement.get(st.id);
        return (
          <div key={st.id} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <span style={{ ...text14, fontWeight: 600, display: 'flex', gap: 8 }}>
              <QuestionNo no={i + 1} />
              {st.text}
            </span>
            <div role="radiogroup" aria-label={st.text} style={stackStyle}>
              {TRIO_ORDER.map((trio) => {
                const isSel = current === trio;
                return (
                  <OptionRow
                    key={trio}
                    as="label"
                    selected={isSel}
                    disabled={disabled}
                    onSelect={() => {
                      const map = new Map(byStatement);
                      map.set(st.id, trio);
                      emit(map);
                    }}
                    circle={
                      <>
                        <input
                          type="radio"
                          name={`${q.uuid}-${st.id}`}
                          checked={isSel}
                          disabled={disabled}
                          onChange={() => {
                            const map = new Map(byStatement);
                            map.set(st.id, trio);
                            emit(map);
                          }}
                          style={{ position: 'absolute', opacity: 0, width: 1, height: 1, margin: 0 }}
                        />
                        <CircleRadio selected={isSel} />
                      </>
                    }
                  >
                    {labels[trio === 'not-given' ? 'notGiven' : trio]}
                  </OptionRow>
                );
              })}
            </div>
          </div>
        );
      })}
    </QuestionCard>
  );
}
