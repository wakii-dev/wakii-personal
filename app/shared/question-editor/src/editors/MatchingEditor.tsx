// MatchingEditor — authoring S4 select-per-statement (matching family, S3a-T3
// Step 4). Legacy có 4 form near-dupe (D.2 inconsistency) — MỘT form duy nhất
// ở đây: statements × options + correctAnswers matrix + allowReuse.
import { Button, Checkbox, Flex, Input, Select, Tag } from '@wakii/ui-kit';

import type { SelectPerStatementQuestion } from '../../../question/src/schema/semantics';
import type { QuestionEditorProps } from './types';

export function MatchingEditor({ question, onChange, disabled }: QuestionEditorProps) {
  const q = question as SelectPerStatementQuestion;

  function patch(p: Partial<SelectPerStatementQuestion>) {
    onChange({ ...q, ...p });
  }

  function setStatement(i: number, text: string) {
    const statements = q.statements.map((s, j) => (j === i ? { ...s, text } : s));
    patch({ statements });
  }

  function addStatement() {
    patch({ statements: [...q.statements, { id: `st-${q.statements.length + 1}`, text: '' }] });
  }

  function removeStatement(i: number) {
    const removed = q.statements[i];
    patch({
      statements: q.statements.filter((_, j) => j !== i),
      correctAnswers: q.correctAnswers?.filter((c) => c.statementId !== removed.id),
      userAnswers: q.userAnswers.filter((a) => a.statementId !== removed.id),
    });
  }

  function setOption(i: number, content: string) {
    const options = q.options.map((o, j) => (j === i ? { ...o, content } : o));
    patch({ options });
  }

  function addOption() {
    const used = new Set(q.options.map((o) => o.key));
    let n = q.options.length;
    let key = String.fromCharCode(65 + n);
    while (used.has(key)) {
      n += 1;
      key = String.fromCharCode(65 + n);
    }
    patch({ options: [...q.options, { key, content: '' }] });
  }

  function removeOption(i: number) {
    const removed = q.options[i];
    patch({
      options: q.options.filter((_, j) => j !== i),
      correctAnswers: q.correctAnswers?.filter((c) => c.optionKey !== removed.key),
      userAnswers: q.userAnswers.filter((a) => a.optionKey !== removed.key),
    });
  }

  function setCorrect(statementId: string, optionKey: string) {
    const others = (q.correctAnswers ?? []).filter((c) => c.statementId !== statementId);
    patch({ correctAnswers: [...others, { statementId, optionKey }] });
  }

  return (
    <Flex vertical gap={12}>
      <Flex justify="space-between" align="center">
        <strong>Matching — ghép câu / đoạn với option</strong>
        <Checkbox
          checked={q.allowReuse}
          disabled={disabled}
          onChange={(checked) => patch({ allowReuse: checked })}
        >
          Cho phép 1 option dùng cho nhiều câu
        </Checkbox>
      </Flex>

      <Flex vertical gap={6}>
        <Flex justify="space-between" align="center">
          <span>Câu / mệnh đề</span>
          <Button size="small" disabled={disabled} onClick={addStatement}>
            + Câu
          </Button>
        </Flex>
        {q.statements.map((s, i) => (
          <Flex key={s.id} gap={8} align="center">
            <Tag>{i + 1}</Tag>
            <Input
              aria-label={`Câu ${i + 1}`}
              disabled={disabled}
              value={s.text}
              onChange={(e) => setStatement(i, e.target.value)}
            />
            <Button size="small" disabled={disabled} onClick={() => removeStatement(i)}>
              Xoá
            </Button>
          </Flex>
        ))}
      </Flex>

      <Flex vertical gap={6}>
        <Flex justify="space-between" align="center">
          <span>Danh sách option</span>
          <Button size="small" disabled={disabled} onClick={addOption}>
            + Option
          </Button>
        </Flex>
        {q.options.map((o, i) => (
          <Flex key={o.key} gap={8} align="center">
            <Tag>{o.key}</Tag>
            <Input
              aria-label={`Option ${o.key}`}
              disabled={disabled}
              value={String(o.content ?? '')}
              onChange={(e) => setOption(i, e.target.value)}
            />
            <Button size="small" disabled={disabled} onClick={() => removeOption(i)}>
              Xoá
            </Button>
          </Flex>
        ))}
      </Flex>

      <Flex vertical gap={6}>
        <span>Đáp án đúng</span>
        {q.statements.map((s, i) => (
          <Flex key={s.id} gap={8} align="center">
            <Tag>{i + 1}</Tag>
            <Select
              ariaLabel={`Đáp án đúng câu ${i + 1}`}
              disabled={disabled}
              style={{ minWidth: 220 }}
              value={q.correctAnswers?.find((c) => c.statementId === s.id)?.optionKey}
              placeholder="— chọn option —"
              showClear
              options={q.options.map((o) => ({
                value: o.key,
                label: `${o.key}: ${String(o.content ?? '')}`,
              }))}
              onChange={(v) => setCorrect(s.id, String(v ?? ''))}
            />
          </Flex>
        ))}
      </Flex>
    </Flex>
  );
}
