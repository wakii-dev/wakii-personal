// ─────────────────────────────────────────────────────────────────────────────
// @wakii/question-editor — BlankDataEntryPlugin port (S3a-T3 Step 4)
//
// Legacy: CompletionAdvanceEditor (Slate) + BlankDataEntryPlugin — author gõ
// passage, chèn blank; plugin data-entry cho nhập correctAnswer + hint từng
// blank, giữ blanks[] đồng bộ với AST (thứ tự passage = số thứ tự blank).
//
// Port v1 (editor-kit chưa tồn tại — W2 order: question-editor TRƯỚC
// editor-kit): model-level, KHÔNG Slate runtime. Token passage `{{hint}}`
// → segments → Slate-shaped editorValue (contract `slate-view.tsx` của
// @wakii/question — blank node `{type:'blank', blankId}`, walker `blankIdOf`
// nhận 3 shape) → question hợp QuestionUnionSchema. Hint render student-side
// như text node gối đầu — WYSIWYG by construction (preview = renderer student).
// Khi editor-kit ra đời: parser/serializer thay bằng Slate plugin, contract
// segments/entries giữ nguyên.
// ─────────────────────────────────────────────────────────────────────────────

import type { SelectIntoBlankQuestion, TextBlankQuestion } from '../../../question/src/schema/semantics';

// ── Segments (model trung gian) ─────────────────────────────────────────────

export type PassageSegment =
  | { kind: 'text'; text: string }
  | { kind: 'blank'; hint?: string };

/** Token passage: `{{hint}}` = blank (hint tuỳ chọn). Round-trip an toàn —
 * text chứa `{{` thoát bằng `\{{`. */
export const BLANK_TOKEN_OPEN = '{{';
export const BLANK_TOKEN_CLOSE = '}}';
export const HINT_PREFIX = '(gợi ý: ';

export function parsePassageTokens(passage: string): PassageSegment[][] {
  // paragraphs tách bằng dòng trống; trong 1 paragraph token inline
  return passage.split(/\n\s*\n/).map((para) => {
    const segments: PassageSegment[] = [];
    let buf = '';
    let i = 0;
    while (i < para.length) {
      if (para.startsWith('\\{{', i)) {
        buf += '{{';
        i += 3;
        continue;
      }
      if (para.startsWith(BLANK_TOKEN_OPEN, i)) {
        const close = para.indexOf(BLANK_TOKEN_CLOSE, i + 2);
        if (close === -1) {
          buf += BLANK_TOKEN_OPEN;
          i += 2;
          continue;
        }
        if (buf) segments.push({ kind: 'text', text: buf });
        buf = '';
        const hint = para.slice(i + 2, close).trim();
        segments.push({ kind: 'blank', hint: hint || undefined });
        i = close + 2;
        continue;
      }
      buf += para[i];
      i += 1;
    }
    if (buf) segments.push({ kind: 'text', text: buf });
    if (segments.length === 0) segments.push({ kind: 'text', text: '' });
    return segments;
  });
}

export function segmentsToPassage(paragraphs: PassageSegment[][]): string {
  return paragraphs
    .map((seg) =>
      seg
        .map((s) => {
          if (s.kind === 'text') return s.text.replaceAll('{{', '\\{{');
          return `${BLANK_TOKEN_OPEN}${s.hint ?? ''}${BLANK_TOKEN_CLOSE}`;
        })
        .join(''),
    )
    .join('\n\n');
}

// ── Slate-shaped editorValue (contract @wakii/question slate-view) ──────────

export interface EditorBlankNode {
  type: 'blank';
  blankId: string;
  children: Array<{ text: string }>;
}

export interface EditorTextNode {
  text: string;
}

export type EditorInlineNode = EditorBlankNode | EditorTextNode;

export interface EditorParagraphNode {
  type: 'paragraph';
  children: EditorInlineNode[];
}

/** Segments → Slate AST. Hint → text node gối đầu SAU blank (`(gợi ý: …)` —
 * renderer student render nguyên văn; extractor đọc lại được). */
export function segmentsToEditorValue(paragraphs: PassageSegment[][], ids: string[]): EditorParagraphNode[] {
  let blankIdx = 0;
  return paragraphs.map((seg) => ({
    type: 'paragraph' as const,
    children: seg.flatMap((s): EditorInlineNode[] => {
      if (s.kind === 'text') return s.text === '' ? [] : [{ text: s.text }];
      const blankId = ids[blankIdx] ?? `blank-${blankIdx + 1}`;
      blankIdx += 1;
      const nodes: EditorInlineNode[] = [{ type: 'blank', blankId, children: [{ text: '' }] }];
      if (s.hint) nodes.push({ text: `${HINT_PREFIX}${s.hint})` });
      return nodes;
    }),
  }));
}

// ── BlankDataEntry — bản ghi soạn từng blank ────────────────────────────────

export interface BlankDataEntry {
  blankId: string;
  /** Số thứ tự 1-based theo passage (legacy: order = no). */
  no: number;
  correctAnswer: string;
  hint?: string;
  /** mode 'option-bank' — blank gói đúng 1 option key. */
  correctOptionKey?: string;
}

export function assignBlankIds(count: number): string[] {
  return Array.from({ length: count }, (_, i) => `blank-${i + 1}`);
}

export function extractBlankHints(value: unknown): Map<string, string> {
  const hints = new Map<string, string>();
  if (!Array.isArray(value)) return hints;
  const nodes = value as Array<Record<string, unknown>>;
  nodes.forEach((node, i) => {
    const children = Array.isArray(node.children) ? (node.children as Array<Record<string, unknown>>) : [];
    children.forEach((child, ci) => {
      const blankId = typeof child.blankId === 'string' ? child.blankId : undefined;
      if (!blankId) return;
      const next = children[ci + 1];
      const text = typeof next?.text === 'string' ? next.text : '';
      const m = text.match(/^\(gợi ý: (.*)\)$/);
      if (m) hints.set(blankId, m[1]);
    });
    void i;
  });
  return hints;
}

// ── Question builders ───────────────────────────────────────────────────────

export interface BuildCompletionInput {
  uuid: string;
  /** Legacy enum value giữ nguyên để trace (vd NOTE_COMPLETION_WITH_HINT). */
  type: string;
  passage: string;
  entries: Array<{ correctAnswer: string; hint?: string }>;
  content?: string;
}

/** CompletionWithHint — mode 'typed' (text-blank S5): author gõ đáp án tự do. */
export function buildCompletionWithHintQuestion(input: BuildCompletionInput): TextBlankQuestion {
  const paragraphs = parsePassageTokens(input.passage);
  const blankCount = paragraphs.flat().filter((s) => s.kind === 'blank').length;
  if (blankCount !== input.entries.length) {
    throw new Error(`passage có ${blankCount} blank nhưng có ${input.entries.length} bản ghi dữ liệu`);
  }
  const ids = assignBlankIds(blankCount);
  const editorValue = segmentsToEditorValue(paragraphs, ids);
  return {
    uuid: input.uuid,
    type: input.type,
    semantic: 'text-blank',
    marked: [],
    markedForReview: false,
    editorValue,
    blanks: ids.map((id, i) => ({
      id,
      no: i + 1,
      correctAnswer: input.entries[i].correctAnswer,
    })),
    userAnswers: [],
  };
}

export interface BuildSelectIntoBlankInput {
  uuid: string;
  type: string;
  passage: string;
  options: Array<{ key: string; content: string }>;
  /** blank i → option key. */
  correct: string[];
}

/** NOTE_COMPLETION_WITH_HINT / FLOW_CHART_DRAG_DROP — mode 'option-bank' (S6):
 * option bank + blank gói option. LƯU Ý: SelectIntoBlankQuestionSchema v1
 * KHÔNG có editorValue (fixture @wakii/question: S6 = blanks + options; AST
 * inline chính thức hoá ở schema v2/editor-kit) — passage giữ ở STATE wizard,
 * question chỉ mang blanks + bank. */
export function buildSelectIntoBlankQuestion(input: BuildSelectIntoBlankInput): SelectIntoBlankQuestion {
  const paragraphs = parsePassageTokens(input.passage);
  const blankCount = paragraphs.flat().filter((s) => s.kind === 'blank').length;
  if (blankCount !== input.correct.length) {
    throw new Error(`passage có ${blankCount} blank nhưng có ${input.correct.length} binding`);
  }
  const ids = assignBlankIds(blankCount);
  return {
    uuid: input.uuid,
    type: input.type,
    semantic: 'select-into-blank',
    marked: [],
    markedForReview: false,
    blanks: ids.map((id, i) => ({ id, no: i + 1 })),
    options: input.options,
    correctAnswers: ids.map((id, i) => ({ blankId: id, optionKey: input.correct[i] })),
    userAnswers: [],
  };
}

/** Mở 1 question có sẵn về lại (passage, entries) cho edit — round-trip của
 * builder. Text-blank: passage + hint đọc lại từ AST (đủ vòng edit). S6
 * select-into-blank: schema v1 KHÔNG mang AST — passage TỔNG HỢP theo số
 * blank (author gõ lại câu; đáp án=optionKey giữ nguyên; limitation ghi ở
 * ADR-0019 → schema v2/editor-kit hoá AST inline). */
export function passageFromQuestion(
  question: TextBlankQuestion | SelectIntoBlankQuestion,
): { passage: string; entries: Array<{ correctAnswer: string; hint?: string }> } {
  if (question.semantic === 'select-into-blank') {
    const s6 = question as SelectIntoBlankQuestion;
    const sorted = s6.blanks.slice().sort((a, b) => a.no - b.no);
    const correctOf = (id: string, i: number) =>
      s6.correctAnswers?.find((c) => c.blankId === id)?.optionKey ?? s6.options[i]?.key ?? '';
    return {
      passage: sorted.map(() => '{{}}').join(' '),
      entries: sorted.map((b, i) => ({ correctAnswer: correctOf(b.id, i) })),
    };
  }
  const hints = extractBlankHints(question.editorValue);
  const blanks = question.blanks.map((b) => ({ id: b.id, no: b.no, correctAnswer: b.correctAnswer }));
  const blankById = new Map(blanks.map((b) => [b.id, b]));
  const paragraphs = parseEditorValueBack(question.editorValue, blankById, hints);
  return {
    passage: segmentsToPassage(paragraphs),
    entries: blanks
      .slice()
      .sort((a, b) => a.no - b.no)
      .map((b) => ({ correctAnswer: b.correctAnswer, hint: hints.get(b.id) })),
  };
}

function parseEditorValueBack(
  value: unknown,
  blankById: Map<string, { id: string; no: number; correctAnswer: string }>,
  hints: Map<string, string>,
): PassageSegment[][] {
  if (!Array.isArray(value)) return [[{ kind: 'text', text: '' }]];
  return (value as Array<Record<string, unknown>>).map((node) => {
    const children = Array.isArray(node.children) ? (node.children as Array<Record<string, unknown>>) : [];
    const segments: PassageSegment[] = [];
    for (let ci = 0; ci < children.length; ci += 1) {
      const child = children[ci];
      const blankId = typeof child.blankId === 'string' ? child.blankId : undefined;
      if (blankId && blankById.has(blankId)) {
        segments.push({ kind: 'blank', hint: hints.get(blankId) });
        // nhảy qua hint-text node gối đầu
        const next = children[ci + 1];
        if (next && typeof next.text === 'string' && /^\(gợi ý: .*\)$/.test(next.text)) ci += 1;
        continue;
      }
      if (typeof child.text === 'string') {
        const last = segments[segments.length - 1];
        if (last?.kind === 'text') last.text += child.text;
        else segments.push({ kind: 'text', text: child.text });
      }
    }
    if (segments.length === 0) segments.push({ kind: 'text', text: '' });
    return segments;
  });
}
