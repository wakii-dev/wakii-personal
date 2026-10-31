// S5 text-blank — doltech Blank DoTest (libs/ui/src/lib/figma/BlankEditor/
// DoTest/Blank.tsx) + QuestionItemGapFillInput: input AUTOSIZE underline —
// trong suốt, KHÔNG viền box, chỉ border-bottom 2px (focus/has-value → accent),
// min-width 83px, font 14/20 medium, kèm chip số câu QuestionV2. ButtonClose ×
// xoá nội dung khi có giá trị (hiện trên hover — CSS class wkq-blank-clear).
import { useMediaQuery } from '@wakii/ui-kit';

import type { TextBlankQuestion } from '../schema/semantics';
import type { QuestionRendererProps } from '../registry';
import { MOBILE_QUERY } from './QuestionRenderer';
import { Q, QuestionCard, QuestionNo, ensureStyles, stackStyle } from './shared';
import { renderEditorValue } from './slate-view';

export const BLANK_INPUT_MIN_WIDTH = 83; // doltech BLANK_INPUT_MIN_WIDTH

const blankInputStyle = {
  background: 'transparent',
  border: 'none',
  borderBottomWidth: 2,
  borderBottomStyle: 'solid' as const,
  borderRadius: 0,
  outline: 'none',
  padding: 0,
  color: Q.ink,
  fontSize: 14,
  fontWeight: 500,
  lineHeight: '20px',
  minWidth: BLANK_INPUT_MIN_WIDTH,
  boxSizing: 'border-box' as const,
};

/** Input underline cho 1 blank — doltech Blank (AutoResizeInputStyled).
 * `showNo=false` — flowchart V2 (showQuestionNo=false): input trần không số. */
export function BlankInput({
  no,
  value,
  disabled,
  onChange,
  showNo = true,
}: {
  no: number | undefined;
  value: string;
  disabled?: boolean;
  onChange: (text: string) => void;
  /** false → không render chip số câu (doltech Blank showQuestionNo=false). */
  showNo?: boolean;
}) {
  const hasValue = value.length > 0;
  return (
    <span
      className={`wkq-blank${hasValue ? ' has-value' : ''}`}
      style={{ display: 'inline-flex', alignItems: 'center', gap: 10, margin: '0 8px', verticalAlign: 'middle' }}
    >
      {showNo && <QuestionNo no={no ?? '?'} />}
      <span style={{ display: 'inline-flex', alignItems: 'center', position: 'relative' }}>
        <input
          className="wkq-blank-input"
          disabled={disabled}
          aria-label={`Ô trống ${no ?? '?'}`}
          placeholder=""
          value={value}
          onChange={(e) => onChange(e.target.value)}
          style={{
            ...blankInputStyle,
            borderBottomColor: hasValue ? Q.accent : Q.ink4,
            width: `${Math.max(BLANK_INPUT_MIN_WIDTH, value.length + 4)}ch`,
          }}
        />
        {hasValue && !disabled && (
          <span
            className="wkq-blank-clear"
            role="button"
            aria-label={`Xoá ô trống ${no ?? '?'}`}
            onClick={() => onChange('')}
            style={{
              position: 'absolute',
              right: -22,
              width: 20,
              height: 20,
              display: undefined,
              placeItems: 'center',
              borderRadius: Q.rPill,
              background: Q.surfaceAlt,
              color: Q.ink,
              fontSize: 11,
              lineHeight: 1,
              cursor: 'pointer',
            }}
          >
            ✕
          </span>
        )}
      </span>
    </span>
  );
}

export function TextBlank({ question, value, onChange, disabled }: QuestionRendererProps) {
  ensureStyles();
  const q = question as TextBlankQuestion;
  const mobile = useMediaQuery(MOBILE_QUERY);
  const answers = (Array.isArray(value) ? value : []).filter(
    (a) => a && typeof a === 'object',
  ) as TextBlankQuestion['userAnswers'];
  const byBlank = new Map(answers.map((a) => [a.blankId, a.userAnswer]));
  const noOf = new Map(q.blanks.map((b) => [b.id, b.no]));

  function emit(blankId: string, userAnswer: string) {
    const next = new Map(byBlank);
    next.set(blankId, userAnswer);
    onChange(
      q.blanks
        .filter((b) => next.has(b.id))
        .map((b) => ({ blankId: b.id, userAnswer: next.get(b.id) ?? '' })),
    );
  }

  // AST có thể KHÔNG chứa đủ node blank (vd diagram/table chỉ có ảnh) —
  // track blank đã render inline, phần còn lại rơi vào danh sách dưới đề.
  const renderedBlankIds = new Set<string>();
  const renderBlank = ({ blankId }: { blankId: string }) => {
    renderedBlankIds.add(blankId);
    return (
      <BlankInput
        no={noOf.get(blankId)}
        value={byBlank.get(blankId) ?? ''}
        disabled={disabled}
        onChange={(text) => emit(blankId, text)}
      />
    );
  };

  const body = renderEditorValue(q.editorValue, renderBlank);
  const missingBlanks = [...q.blanks].filter((b) => !renderedBlankIds.has(b.id)).sort((a, b) => a.no - b.no);
  return (
    <QuestionCard mobile={mobile} testId="text-blank-card">
      {body}
      {missingBlanks.length > 0 && (
        <div style={{ ...stackStyle, gap: 6 }}>
          {missingBlanks.map((b) => (
            <div key={b.id} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <BlankInput
                no={b.no}
                value={byBlank.get(b.id) ?? ''}
                disabled={disabled}
                onChange={(text) => emit(b.id, text)}
              />
            </div>
          ))}
        </div>
      )}
    </QuestionCard>
  );
}
