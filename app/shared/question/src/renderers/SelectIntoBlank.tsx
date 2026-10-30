// S6 select-into-blank — option bank vào blanks (§21.1 "dnd / dropdown per
// blank"). Legacy: NOTE_COMPLETION_WITH_HINT (+ MATCHING_DRAG_DROP_V2 mapping
// misleading chết ở legacy-map). v1: dropdown per blank (interaction đơn, dùng
// được cả touch) — drag-to-blank là polish sau khi editor-kit có bank chung.
import { Select } from '@wakii/ui-kit';

import type { SelectIntoBlankQuestion } from '../schema/semantics';
import type { QuestionRendererProps } from '../registry';
import { ItemNumber, stackStyle, OptionContent } from './shared';
import { renderEditorValue } from './slate-view';

export function SelectIntoBlank({ question, value, onChange, disabled }: QuestionRendererProps) {
  const q = question as SelectIntoBlankQuestion;
  const answers = (Array.isArray(value) ? value : []).filter(
    (a) => a && typeof a === 'object',
  ) as SelectIntoBlankQuestion['userAnswers'];
  const byBlank = new Map(answers.map((a) => [a.blankId, a.optionKey]));
  const noOf = new Map(q.blanks.map((b) => [b.id, b.no]));
  const contentOf = new Map(q.options.map((o) => [o.key, o.content]));

  function emit(blankId: string, optionKey: string | undefined) {
    const rest = answers.filter((a) => a.blankId !== blankId);
    onChange(optionKey ? [...rest, { blankId, optionKey }] : rest);
  }

  const renderBlank = ({ blankId }: { blankId: string }) => (
    <span style={{ display: 'inline-block', width: 160, margin: '0 4px', verticalAlign: 'middle' }}>
      <Select
        ariaLabel={`Chọn đáp án cho ô trống ${noOf.get(blankId) ?? '?'}`}
        value={byBlank.get(blankId)}
        disabled={disabled}
        placeholder={`Ô ${noOf.get(blankId) ?? '?'}`}
        onChange={(next) => emit(blankId, Array.isArray(next) ? undefined : next)}
        options={q.options.map((opt) => ({
          value: opt.key,
          label: labelOf(opt.key, contentOf.get(opt.key)),
        }))}
      />
    </span>
  );

  // editorValue (AST Slate) KHÔNG nằm trong SelectIntoBlankQuestionSchema v1
  // (T1 giữ S6 = blanks + options) — đọc loose: đề có AST (legacy WithHint luôn
  // có) thì render inline, ngược lại fallback list; schema v2 (T3 editor-kit)
  // sẽ chính thức hoá field này.
  const editorValue: unknown = (q as { editorValue?: unknown }).editorValue ?? null;
  const body = renderEditorValue(editorValue, renderBlank);
  return (
    <div style={stackStyle}>
      {body}
      {body === null && (
        <div style={{ ...stackStyle, gap: 6 }}>
          {[...q.blanks].sort((a, b) => a.no - b.no).map((b) => (
            <div key={b.id} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <ItemNumber n={b.no} />
              {renderBlank({ blankId: b.id })}
            </div>
          ))}
        </div>
      )}
      {/* Bank option — legacy WithHint luôn hiển thị bank dưới đề */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: 8,
          padding: '10px 12px',
          border: '1px dashed var(--wk-color-line, #d4d4d8)',
          borderRadius: 10,
        }}
      >
        {q.options.map((opt) => (
          <span
            key={opt.key}
            style={{
              padding: '2px 10px',
              border: '1px solid var(--wk-color-line, #e4e4e7)',
              borderRadius: 999,
              fontSize: 13,
            }}
          >
            <OptionContent content={opt.content} />
          </span>
        ))}
      </div>
    </div>
  );
}

function labelOf(key: string, content: unknown): string {
  if (typeof content === 'string' && content.length > 0) {
    return content.length > 40 ? `${content.slice(0, 39)}…` : content;
  }
  return key;
}
