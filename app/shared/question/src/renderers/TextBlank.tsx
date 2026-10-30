// S5 text-blank — view mode của blank plugin (§21.1 "Slate blank plugin (view)").
// Legacy gộp ≥8 shape (§21.4 #1): SENTENCE_COMPLETE, NOTE_COMPLETION_*, FLOW_CHART_GAP_FILL,
// SHORT_ANSWER… — hết chung contract id-keyed blanks; editorValue (AST Slate)
// có node blank-v2 → input inline; không có AST → fallback list theo `blanks`.
import { Input } from '@wakii/ui-kit';

import type { TextBlankQuestion } from '../schema/semantics';
import type { QuestionRendererProps } from '../registry';
import { ItemNumber, stackStyle } from './shared';
import { renderEditorValue } from './slate-view';

export function TextBlank({ question, value, onChange, disabled }: QuestionRendererProps) {
  const q = question as TextBlankQuestion;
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

  const renderBlank = ({ blankId }: { blankId: string }) => (
    <BlankInput
      no={noOf.get(blankId)}
      value={byBlank.get(blankId) ?? ''}
      disabled={disabled}
      onChange={(text) => emit(blankId, text)}
    />
  );

  const body = renderEditorValue(q.editorValue, renderBlank);
  return (
    <div style={stackStyle}>
      {body}
      {body === null && (
        <div style={{ ...stackStyle, gap: 6 }}>
          {[...q.blanks].sort((a, b) => a.no - b.no).map((b) => (
            <label key={b.id} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <ItemNumber n={b.no} />
              <BlankInput
                no={b.no}
                value={byBlank.get(b.id) ?? ''}
                disabled={disabled}
                onChange={(text) => emit(b.id, text)}
              />
            </label>
          ))}
        </div>
      )}
    </div>
  );
}

/** Input inline cho 1 blank — width cố định, label a11y theo số thứ tự. */
export function BlankInput({
  no,
  value,
  disabled,
  onChange,
  width = 120,
}: {
  no: number | undefined;
  value: string;
  disabled?: boolean;
  onChange: (text: string) => void;
  width?: number;
}) {
  return (
    <span style={{ display: 'inline-block', width, margin: '0 4px' }}>
      <Input
        size="small"
        disabled={disabled}
        aria-label={`Ô trống ${no ?? '?'}`}
        placeholder={no !== undefined ? String(no) : '?'}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </span>
  );
}
