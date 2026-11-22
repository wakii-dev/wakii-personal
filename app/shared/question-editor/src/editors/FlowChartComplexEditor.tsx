// FlowChartComplexEditor — editor V2 cho FLOW_CHART_COMPLEX (S3a-T3 Step 4).
// Legacy stuck V1: canvas spots trên ảnh diagram (alias DIAGRAM_LABEL_COMPLETION,
// variant 'spots' — legacy-map). V2 (decision — brief): cấu trúc hoá thành
// DANH SÁCH node flow — mỗi node = nhãn + optional blank (đáp án + gợi ý);
// render flow dọc với connector, KHÔNG cần ảnh. Output = text-blank question
// (editorValue Slate-shaped, blanks đánh số theo node) — renderer student
// render TextBlank thường (blank inline) — WYSIWYG đủ cho flow dạng text.
import { Button, Flex, Input, Tag } from '@wakii/ui-kit';
import { useState } from 'react';

import type { TextBlankQuestion } from '../../../question/src/schema/semantics';
import type { QuestionEditorProps } from './types';

export interface FlowNode {
  id: string;
  /** Nhãn node (giai đoạn / bước trong flow). */
  label: string;
  /** blank của node — undefined = node tĩnh (không điền). */
  blank?: { correctAnswer: string; hint?: string };
}

let nodeSeq = 0;
export function newNodeId(): string {
  nodeSeq += 1;
  return `flow-node-${nodeSeq}`;
}

export function nodesFromQuestion(question: TextBlankQuestion): Array<FlowNode & { blankId: string }> {
  const hints = new Map<string, string>();
  if (Array.isArray(question.editorValue)) {
    for (const node of question.editorValue as Array<Record<string, unknown>>) {
      const children = Array.isArray(node.children) ? (node.children as Array<Record<string, unknown>>) : [];
      children.forEach((child, ci) => {
        const blankId = typeof child.blankId === 'string' ? child.blankId : undefined;
        if (!blankId) return;
        const next = children[ci + 1];
        const m = typeof next?.text === 'string' ? next.text.match(/^\(gợi ý: (.*)\)$/) : null;
        if (m) hints.set(blankId, m[1]);
      });
    }
  }
  return question.blanks
    .slice()
    .sort((a, b) => a.no - b.no)
    .map((b) => ({
      id: `flow-${b.id}`,
      blankId: b.id,
      label: nodeLabelFor(question, b.id),
      blank: { correctAnswer: b.correctAnswer, hint: hints.get(b.id) },
    }));
}

function nodeLabelFor(question: TextBlankQuestion, blankId: string): string {
  if (!Array.isArray(question.editorValue)) return '';
  for (const node of question.editorValue as Array<Record<string, unknown>>) {
    const children = Array.isArray(node.children) ? (node.children as Array<Record<string, unknown>>) : [];
    const idx = children.findIndex((c) => c.blankId === blankId);
    if (idx === -1) continue;
    const before = children.slice(0, idx);
    const text = before
      .map((c) => (typeof c.text === 'string' ? c.text : ''))
      .join('')
      .trim();
    return text.replace(/[—–-]\s*$/, '').trim();
  }
  return '';
}

export function FlowChartComplexEditor({ question, onChange, disabled }: QuestionEditorProps) {
  const q = question as TextBlankQuestion;
  const [nodes, setNodes] = useState<Array<FlowNode & { blankId: string }>>(() =>
    q.semantic === 'text-blank' ? nodesFromQuestion(q) : [],
  );

  function emit(next: Array<FlowNode & { blankId: string }>) {
    setNodes(next);
    if (disabled) return;
    // CHỈ node blank sinh blank entry (node tĩnh = text thường); no = thứ tự
    // TRONG các node blank; blankId GIỮ NGUYÊN khi xoá (ổn định để trace).
    const blankNodes = next.filter((n) => n.blank);
    const blanks = blankNodes.map((n, i) => ({
      id: n.blankId,
      no: i + 1,
      correctAnswer: n.blank!.correctAnswer,
    }));
    const editorValue = [
      {
        type: 'paragraph',
        children: next.flatMap((n, i): Array<Record<string, unknown>> => {
          const parts: Array<Record<string, unknown>> = [];
          if (i > 0) parts.push({ text: ' → ' });
          if (n.label) parts.push({ text: n.label });
          if (n.blank) {
            parts.push({ type: 'blank', blankId: n.blankId, children: [{ text: '' }] });
            if (n.blank.hint) parts.push({ text: `(gợi ý: ${n.blank.hint})` });
          }
          return parts;
        }),
      },
    ];
    onChange({
      ...q,
      blanks,
      editorValue,
    } as TextBlankQuestion);
  }

  function addNode(withBlank: boolean) {
    // blankId KHÔNG collision: max(blank-N) hiện có + 1 (id giữ nguyên khi xoá — list lỗ)
    const maxNo = nodes.reduce((acc, n) => {
      const m = n.blankId.match(/^blank-(\d+)$/);
      return m ? Math.max(acc, Number(m[1])) : acc;
    }, 0);
    const node: FlowNode & { blankId: string } = {
      id: newNodeId(),
      blankId: `blank-${maxNo + 1}`,
      label: '',
      ...(withBlank ? { blank: { correctAnswer: '' } } : {}),
    };
    emit([...nodes, node]);
  }

  function patchNode(i: number, patch: Partial<FlowNode>) {
    emit(nodes.map((n, j) => (j === i ? { ...n, ...patch } : n)));
  }

  function removeNode(i: number) {
    emit(nodes.filter((_, j) => j !== i));
  }

  return (
    <Flex vertical gap={10}>
      <Flex justify="space-between" align="center">
        <strong>Flow chart (V2 — danh sách node, không cần ảnh diagram)</strong>
        <Flex gap={6}>
          <Button size="small" disabled={disabled} onClick={() => addNode(true)}>
            + Node blank
          </Button>
          <Button size="small" disabled={disabled} onClick={() => addNode(false)}>
            + Node tĩnh
          </Button>
        </Flex>
      </Flex>
      {nodes.map((n, i) => (
        <Flex key={n.id} vertical gap={4} >
          <Flex gap={8} align="center">
            <Tag>{i + 1}</Tag>
            <Input
              aria-label={`Nhãn node ${i + 1}`}
              disabled={disabled}
              placeholder="Nhãn giai đoạn"
              value={n.label}
              onChange={(e) => patchNode(i, { label: e.target.value })}
            />
            <Button size="small" disabled={disabled} onClick={() => removeNode(i)}>
              Xoá
            </Button>
          </Flex>
          {n.blank && (
            <Flex gap={8} align="center" style={{ paddingLeft: 42 }}>
              <Input
                aria-label={`Đáp án node ${i + 1}`}
                disabled={disabled}
                placeholder="Đáp án đúng"
                value={n.blank.correctAnswer}
                onChange={(e) =>
                  patchNode(i, { blank: { ...n.blank!, correctAnswer: e.target.value } })
                }
                style={{ maxWidth: 220 }}
              />
              <Input
                aria-label={`Gợi ý node ${i + 1}`}
                disabled={disabled}
                placeholder="Gợi ý (tuỳ chọn)"
                value={n.blank.hint ?? ''}
                onChange={(e) =>
                  patchNode(i, { blank: { ...n.blank!, hint: e.target.value || undefined } })
                }
                style={{ maxWidth: 220 }}
              />
            </Flex>
          )}
          {i < nodes.length - 1 && <span aria-hidden>↓</span>}
        </Flex>
      ))}
      {nodes.length === 0 && <span>Flow trống — thêm node blank (cần điền) hoặc node tĩnh.</span>}
    </Flex>
  );
}
