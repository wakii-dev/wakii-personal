// Table completion — VARIANT S5 (§21.2: TABLE_COMPLETION = "blankId-keyed
// table", FLOWCHART_ANSWER = sentence-complete + heading). Đây là presentation
// variant của text-blank, KHÔNG phải semantic riêng: AST có node `table` →
// render bảng + input trong ô; không có AST → grid số theo blanks (fallback
// giống legacy khi đề chỉ có bảng đáp án).
//
// pickRendererId() chọn renderer này cho text-blank có bảng — registry vẫn 1
// entry/semantic + 2 variant id (12 renderer T2 = 10 semantics + 2 variant).
import type { QuestionRendererProps } from '../registry';
import type { TextBlankQuestion } from '../schema/semantics';
import { ItemNumber, stackStyle } from './shared';
import { renderEditorValue } from './slate-view';
import { BlankInput } from './TextBlank';

export function TableCompletion({ question, value, onChange, disabled }: QuestionRendererProps) {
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
      width={96}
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
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))',
            gap: 8,
          }}
        >
          {[...q.blanks].sort((a, b) => a.no - b.no).map((b) => (
            <label key={b.id} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <ItemNumber n={b.no} />
              <BlankInput
                no={b.no}
                width={110}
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
