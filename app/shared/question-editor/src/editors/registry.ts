// ─────────────────────────────────────────────────────────────────────────────
// @wakii/question-editor — editor registry (S3a-T3 Step 4)
//
// Cùng triết lý registry-thay-switch với renderer (loud-fail, không silent
// default). Key 2 tầng:
//   1. legacy-type rule  — "legacy:<ENUM>" (vd legacy:QuestionTypeEnum.FLOW_CHART_COMPLEX)
//      → editor chuyên biệt khi legacy type cần UI riêng (FLOW_CHART_COMPLEX
//      V2 — legacy stuck V1, deep-read).
//   2. semantic key      — semanticId hoặc `semanticId:variant` (variant từ
//      legacy-map, vd 'text-blank:spots').
// Resolve theo question: legacy rule (q.type) → semantic:variant → semantic.
// ─────────────────────────────────────────────────────────────────────────────

import { legacyEntry } from '../../../question/src/legacy-map';
import type { AnyQuestion } from '../../../question/src/schema/semantics';
import type { EditorDef } from './types';

const editors = new Map<string, EditorDef>();

export function registerEditor(key: string, def: EditorDef): void {
  editors.set(key, def);
}

export function resolveEditor(key: string): EditorDef {
  const def = editors.get(key);
  if (!def) throw new Error(`no editor for ${key}`); // loud — khác legacy silent default
  return def;
}

export function registeredEditorKeys(): string[] {
  return [...editors.keys()].sort();
}

function variantOf(question: AnyQuestion): string | null {
  const entry = legacyEntry(question.type);
  return entry?.variant ?? null;
}

/** Chuỗi key ứng viên theo thứ tự ưu tiên cho 1 question. */
export function editorKeysForQuestion(question: AnyQuestion): string[] {
  const keys: string[] = [`legacy:${question.type}`];
  const variant = variantOf(question);
  if (variant) keys.push(`${question.semantic}:${variant}`);
  keys.push(question.semantic);
  return keys;
}

/**
 * Resolve editor cho 1 question — legacy rule trước, rồi semantic:variant,
 * rồi semantic. Không key nào đăng ký → THROW LOUD (author thấy ngay, không
 * rơi vào editor sai như legacy).
 */
export function resolveEditorForQuestion(question: AnyQuestion): EditorDef {
  for (const key of editorKeysForQuestion(question)) {
    const def = editors.get(key);
    if (def) return def;
  }
  throw new Error(`no editor for ${question.semantic} (type ${question.type})`);
}

/** Key picker cho "thêm câu hỏi" — mọi editor đã đăng ký trừ legacy rules. */
export function pickerEntries(): Array<{ key: string; def: EditorDef }> {
  return [...editors.entries()]
    .filter(([key]) => !key.startsWith('legacy:'))
    .map(([key, def]) => ({ key, def }))
    .sort((a, b) => a.key.localeCompare(b.key));
}
