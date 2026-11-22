// DRAG_OUT(_V2) — variant S4 (select-per-statement) 1:1 doltech
// libs/modules/src/lib/student-do-test-questions/TestQuestionV2/DragOutAnswerV2.tsx
// (bảng lựa chọn = MatchingTableSelection: TableRowSelection trái + header
// A/B/C phải + ô tick OptionItem/OptionBordered với crosshair hover):
// hàng statement = QuestionV2 số + Title (radius 12, border neutral20,
// padding 8px 22px 8px 12px) — đã trả lời thì text JOIN với đáp án màu
// blue100; cột = option letters (header 36px, border blue40 khi option đã
// dùng); click ô → answer(row, option). KHÔNG khoá option đã dùng (doltech
// không lock). Panel ảnh với label (DragOutV2 Image) không có trong schema
// S4 — adapter cấp statements/options; ảnh bỏ qua (ghi report).
import { useState } from 'react';
import { useMediaQuery } from '@wakii/ui-kit';
import { colorsV2 } from '../../../dol-theme';

import type { QuestionRendererProps } from '../registry';
import type { SelectPerStatementQuestion } from '../schema/semantics';
import { MOBILE_QUERY } from './QuestionRenderer';
import { OptionContent, QuestionCard, QuestionNo, ensureStyles, numberToABC, text14 } from './shared';

/** CheckBold — IconSystemV2EssentialCheckBold (path gốc doltech, 24×24). */
function CheckBold({ color }: { color: string }) {
  return (
    <svg aria-hidden="true" width={20} height={20} viewBox="0 0 24 24" style={{ display: 'block' }}>
      <path
        d="M9.75 15l-3.375-3.375a1.591 1.591 0 00-2.25 2.25L8.69 18.44a1.5 1.5 0 002.122 0l9.064-9.064a1.591 1.591 0 00-2.25-2.25L9.75 15z"
        fill={color}
      />
    </svg>
  );
}

export function DragOut({ question, value, onChange, disabled }: QuestionRendererProps) {
  ensureStyles();
  const q = question as SelectPerStatementQuestion;
  const mobile = useMediaQuery(MOBILE_QUERY);
  const answers = (Array.isArray(value) ? value : []).filter(
    (a) => a && typeof a === 'object',
  ) as SelectPerStatementQuestion['userAnswers'];
  const byStatement = new Map(answers.map((a) => [a.statementId, a.optionKey]));
  const usedKeys = new Set(answers.map((a) => a.optionKey));
  // Crosshair hover — doltech hoverObj {dropIndex, dragIndex}
  const [hover, setHover] = useState<{ row: number; col: number } | null>(null);

  function emit(statementId: string, optionKey: string | undefined) {
    const rest = answers.filter((a) => a.statementId !== statementId);
    onChange(optionKey ? [...rest, { statementId, optionKey }] : rest);
  }

  return (
    <QuestionCard mobile={mobile} testId="drag-out-card">
      <div className="dol-question drag-out-answer" style={{ display: 'grid', gap: 4 }}>
        {/* Table — grid `auto 1fr` gap 4 (TableContent) */}
        <div style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gridAutoRows: '1fr', gap: 4 }}>
          {/* Cột statement — TableRowSelection: grid 40px/1fr + Title radius 12 */}
          <div style={{ display: 'grid', gridTemplateRows: `40px repeat(${q.statements.length}, 1fr)`, gap: 4 }}>
            <div />
            {q.statements.map((st, i) => {
              const current = byStatement.get(st.id);
              const answered = current !== undefined;
              return (
                <div key={st.id} style={{ display: 'grid', gridTemplateColumns: '40px 1fr', alignItems: 'center' }}>
                  <QuestionNo no={i + 1} />
                  <div
                    style={{
                      height: '100%',
                      display: 'flex',
                      alignItems: 'center',
                      padding: '8px 22px 8px 12px',
                      borderRadius: 12,
                      borderWidth: 1,
                      borderStyle: 'solid',
                      borderColor: colorsV2.neutral20,
                      background: colorsV2.white100,
                    }}
                  >
                    {/* TableRowSelection: đã trả lời → text blue100 (không show text đáp án) */}
                    <span style={{ ...text14, color: answered ? colorsV2.blue100 : colorsV2.neutralPrimary }}>
                      <OptionContent content={st.text} />
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
          {/* Cột tick — header letters + GroupOptions per row */}
          <div style={{ display: 'grid', gridTemplateRows: `40px repeat(${q.statements.length}, 1fr)`, gap: 4 }}>
            {/* HeaderTextColumn — A/B/C 36px, border blue40 khi đã dùng */}
            <div style={{ display: 'grid', gridAutoFlow: 'column', alignItems: 'end', gap: 4 }}>
              {q.options.map((opt, oi) => (
                <span
                  key={opt.key}
                  className={usedKeys.has(opt.key) ? 'with-option-selected' : undefined}
                  style={{
                    display: 'flex',
                    height: 36,
                    padding: 8,
                    flexDirection: 'column',
                    justifyContent: 'center',
                    alignItems: 'center',
                    borderRadius: 12,
                    ...(usedKeys.has(opt.key)
                      ? { borderWidth: 1, borderStyle: 'solid' as const, borderColor: colorsV2.blue40 }
                      : {}),
                    fontSize: 14,
                    lineHeight: '20px',
                    fontWeight: 600,
                    color: colorsV2.neutralPrimary,
                  }}
                >
                  {numberToABC(oi + 1)}
                </span>
              ))}
            </div>
            {q.statements.map((st, ri) => {
              const current = byStatement.get(st.id);
              return (
                <div key={st.id} style={{ display: 'grid', gridAutoFlow: 'column', gap: 4 }}>
                  {q.options.map((opt, ci) => {
                    const selected = current === opt.key;
                    const guided =
                      hover !== null &&
                      ((ri === hover.row && ci < hover.col) || (ri < hover.row && ci === hover.col));
                    return (
                      <div
                        key={opt.key}
                        role="checkbox"
                        aria-checked={selected}
                        aria-label={`${st.text} — ${numberToABC(ci + 1)}`}
                        className={`wkq-cell${selected ? ' selected' : ''}${guided ? ' item-hovered' : ''}`}
                        onMouseOver={() => setHover({ row: ri, col: ci })}
                        onMouseOut={() => setHover(null)}
                        onClick={() => {
                          if (disabled) return;
                          emit(st.id, selected ? undefined : opt.key);
                        }}
                        style={{
                          display: 'flex',
                          minHeight: 40,
                          width: '100%',
                          padding: 4,
                          alignItems: 'center',
                          justifyContent: 'center',
                          background: colorsV2.white100,
                          borderRadius: 12,
                          borderWidth: 1,
                          borderStyle: 'solid',
                          borderColor: selected
                            ? colorsV2.blue100
                            : guided
                              ? colorsV2.blue40
                              : colorsV2.neutral20,
                          cursor: disabled ? 'default' : 'pointer',
                        }}
                      >
                        <span
                          className={selected ? 'selected' : undefined}
                          style={{
                            minWidth: 40,
                            width: '100%',
                            height: '100%',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            borderRadius: 8,
                            background: selected ? colorsV2.blue10 : 'transparent',
                          }}
                        >
                          <CheckBold color={selected ? colorsV2.blue100 : colorsV2.neutral20} />
                        </span>
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </QuestionCard>
  );
}
