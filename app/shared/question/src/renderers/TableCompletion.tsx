// Table completion — VARIANT S5 (§21.2: TABLE_COMPLETION = "blankId-keyed
// table"). doltech TableCompletionAnswer (libs/domains/ielts-test/src/ui/
// questions/TableCompletionAnswer/): bảng Slate + Blank underline trong ô
// (QuestionV2 số + input border-bottom 2px — không box). Đây là presentation
// variant của text-blank, KHÔNG phải semantic riêng: AST có node `table` →
// render bảng + input trong ô; không có AST → grid số theo blanks.
//
// pickRendererId() chọn renderer này cho text-blank có bảng — registry vẫn 1
// entry/semantic + 2 variant id (12 renderer T2 = 10 semantics + 2 variant).
import { useMediaQuery } from '@wakii/ui-kit';

import type { QuestionRendererProps } from '../registry';
import type { TextBlankQuestion } from '../schema/semantics';
import { MOBILE_QUERY } from './QuestionRenderer';
import { QuestionCard, ensureStyles } from './shared';
import { renderEditorValue } from './slate-view';
import { BlankInput } from './TextBlank';

export function TableCompletion({ question, value, onChange, disabled }: QuestionRendererProps) {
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

  // AST table có thể thiếu 1 vài node blank — phần chưa render rơi vào grid dưới.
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
    <QuestionCard mobile={mobile} testId="table-completion-card">
      {body}
      {missingBlanks.length > 0 && (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))',
            gap: 8,
          }}
        >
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
