// ─────────────────────────────────────────────────────────────────────────────
// @wakii/question-editor — Excel import với CẢ HAI hành vi legacy (S3a-T3 Step 2)
//
// Drift legacy (deep-read 2026-10-29 + S0.5 Task 5): 2 family nhìn giống nhau
// nhưng behavior KHÁC nhau —
//   k10  = validate INLINE: client validate TOÀN BỘ rows, sạch mới gọi import
//          (1 lỗi → không import gì).
//   g12  = QUEUE + POLLING: upload → job handle → poll status tới done|failed.
// Cả hai sống sau config (`excelImportMode: 'validate' | 'queue'`) tới khi
// drift decision chốt — artifact: characterization/artifacts/drift-findings.md
// (S0.5, doltech characterization workspace — decision: docs/adr/0019).
//
// Format v1: CSV/TSV paste hoặc file text (parser tự nhận diện , ; \t, xử lý
// quote). Binary .xlsx là adapter sau (cùng engine, khác parser) — ADR-0019.
// ─────────────────────────────────────────────────────────────────────────────

// Cùng package với `question/` (fe-shared subpath) — import RELATIVE để cả
// vitest (app/shared root) lẫn rspack remote đều resolve được không qua
// self-reference. Consumer bên ngoài import qua '@wakii/fe-shared/question-editor'.
import { semanticForLegacyKey } from '../../question/src/legacy-map';
import { isQuestionValid, type SemanticId } from '../../question/src/schema/semantics';
import type { ExcelImportMode } from './wizard-config';

export type { ExcelImportMode };

// ── Parser CSV/TSV (không deps) ─────────────────────────────────────────────

export function detectDelimiter(text: string): ',' | ';' | '\t' {
  const line = text.split(/\r?\n/).find((l) => l.trim() !== '') ?? '';
  const counts: Array<[string, number]> = [
    ['\t', (line.match(/\t/g) ?? []).length],
    [';', (line.match(/;/g) ?? []).length],
    [',', (line.match(/,/g) ?? []).length],
  ];
  counts.sort((a, b) => b[1] - a[1]);
  return counts[0][1] > 0 ? (counts[0][0] as ',' | ';' | '\t') : ',';
}

/** Parse delimited text → rows (xử lý quote "" escape + multi-line cell). */
export function parseDelimited(text: string, delimiter?: string): string[][] {
  const d = delimiter ?? detectDelimiter(text);
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === d) {
      row.push(cell);
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i += 1;
      row.push(cell);
      cell = '';
      if (row.some((c) => c.trim() !== '')) rows.push(row);
      row = [];
    } else {
      cell += ch;
    }
  }
  row.push(cell);
  if (row.some((c) => c.trim() !== '')) rows.push(row);
  return rows;
}

// ── Column mapping + row model ──────────────────────────────────────────────

export interface ColumnMap {
  type: string;
  content: string;
  options?: string;
  correctAnswer?: string;
  hint?: string;
  explanation?: string;
  skill?: string;
  level?: string;
}

export const DEFAULT_COLUMN_MAP: ColumnMap = {
  type: 'type',
  content: 'content',
  options: 'options',
  correctAnswer: 'correctAnswer',
  hint: 'hint',
  explanation: 'explanation',
  skill: 'skill',
  level: 'level',
};

export interface ImportRow {
  row: number;
  type: string;
  content: string;
  options: string;
  correctAnswer: string;
  hint: string;
  explanation: string;
  skill: string;
  level: string;
}

export function rowsToRecords(text: string, map: ColumnMap = DEFAULT_COLUMN_MAP): {
  header: string[];
  records: ImportRow[];
  headerErrors: string[];
} {
  const rows = parseDelimited(text);
  const headerErrors: string[] = [];
  if (rows.length === 0) return { header: [], records: [], headerErrors: ['file rỗng'] };
  const header = rows[0].map((h) => h.trim());
  const idx = (col: string) => (col ? header.indexOf(col) : -1);
  for (const col of [map.type, map.content]) {
    if (idx(col) === -1) headerErrors.push(`thiếu cột bắt buộc "${col}"`);
  }
  const at = (r: string[], col?: string) => (col ? (r[idx(col)] ?? '').trim() : '');
  const records = rows.slice(1).map((r, i) => ({
    row: i + 2, // 1-based + header row — khớp số dòng trong Excel
    type: at(r, map.type),
    content: at(r, map.content),
    options: at(r, map.options),
    correctAnswer: at(r, map.correctAnswer),
    hint: at(r, map.hint),
    explanation: at(r, map.explanation),
    skill: at(r, map.skill),
    level: at(r, map.level),
  }));
  return { header, records, headerErrors };
}

// ── Row → question build (CSV-friendly subset) ──────────────────────────────

export interface RowError {
  row: number;
  field?: string;
  message: string;
}

/** options cell: "A:Paris|B:London" hoặc "Paris|London" (key tự sinh A,B,C…). */
export function parseOptionsCell(cell: string): Array<{ key: string; content: string }> {
  if (!cell) return [];
  return cell.split('|').map((part, i) => {
    const m = part.match(/^\s*([A-Za-z0-9])\s*[:：]\s*(.+)$/);
    if (m) return { key: m[1].toUpperCase(), content: m[2].trim() };
    return { key: String.fromCharCode(65 + i), content: part.trim() };
  });
}

/** Xây draft question từ 1 record — trả về raw payload; caller kiểm bằng
 * `isQuestionValid` (import KHÔNG bao giờ emit question sai schema). */
export function buildQuestionFromRecord(rec: ImportRow): { payload: unknown } | { error: RowError } {
  const semantic: SemanticId | null = semanticForLegacyKey(rec.type) ?? (SEMANTIC_IDS_SAFE.has(rec.type as SemanticId) ? (rec.type as SemanticId) : null);
  if (!semantic) {
    return { error: { row: rec.row, field: 'type', message: `type "${rec.type}" không map được semantic (legacy-map)` } };
  }
  const uuid = `import-${rec.row}-${Math.random().toString(36).slice(2, 8)}`;
  if (semantic === 'single-choice' || semantic === 'multi-choice') {
    const options = parseOptionsCell(rec.options);
    if (options.length < 2) {
      return { error: { row: rec.row, field: 'options', message: 'choice cần ≥2 options (A:x|B:y)' } };
    }
    const keys = new Set(options.map((o) => o.key));
    const correct = rec.correctAnswer.split('|').map((s) => s.trim().toUpperCase()).filter(Boolean);
    if (correct.length === 0) {
      return { error: { row: rec.row, field: 'correctAnswer', message: 'thiếu correctAnswer' } };
    }
    for (const c of correct) {
      if (!keys.has(c)) {
        return { error: { row: rec.row, field: 'correctAnswer', message: `key "${c}" không có trong options` } };
      }
    }
    if (semantic === 'single-choice' && correct.length !== 1) {
      return { error: { row: rec.row, field: 'correctAnswer', message: 'single-choice đúng 1 đáp án' } };
    }
    // LƯU Ý: schema v1 choice không có stem field — rec.content sống ở group
    // level (schema v2 sẽ chính thức hoá); payload chỉ mang answer surface.
    return {
      payload: {
        uuid,
        type: rec.type,
        semantic,
        options,
        correctOptions: correct,
        userAnswers: [],
      },
    };
  }
  if (semantic === 'three-way') {
    const v = rec.correctAnswer.trim().toLowerCase();
    const alias: Record<string, string> = {
      true: 'true', false: 'false', 'not-given': 'not-given', notgiven: 'not-given',
      yes: 'true', no: 'false', đúng: 'true', sai: 'false',
    };
    if (!(v in alias)) {
      return { error: { row: rec.row, field: 'correctAnswer', message: 'three-way cần true/false/not-given' } };
    }
    return {
      payload: {
        uuid,
        type: rec.type,
        semantic,
        preset: rec.type.includes('YNN') ? 'yes-no-not-given' : 'true-false-not-given',
        statements: [{ id: 's1', text: rec.content }],
        correctAnswers: [{ statementId: 's1', value: alias[v] }],
        userAnswers: [],
      },
    };
  }
  if (semantic === 'text-blank') {
    if (!rec.correctAnswer) {
      return { error: { row: rec.row, field: 'correctAnswer', message: 'text-blank cần correctAnswer' } };
    }
    return {
      payload: {
        uuid,
        type: rec.type,
        semantic,
        editorValue: [{ type: 'paragraph', children: [{ type: 'text', text: rec.content }] },
          { type: 'blank', blankId: 'blank-1', children: [{ type: 'text', text: '' }] }],
        blanks: [{ id: 'blank-1', no: 1, correctAnswer: rec.correctAnswer }],
        userAnswers: [],
      },
    };
  }
  return {
    error: {
      row: rec.row,
      field: 'type',
      message: `semantic "${semantic}" chưa hỗ trợ import v1 (choice/three-way/text-blank)`,
    },
  };
}

const SEMANTIC_IDS_SAFE: ReadonlySet<string> = new Set([
  'single-choice', 'multi-choice', 'three-way', 'select-per-statement', 'text-blank',
  'select-into-blank', 'drag-pair', 'ordered-list', 'record-audio', 'categorize',
]);

// ── Validate (k10 — inline) ─────────────────────────────────────────────────

export interface ValidateResult {
  ok: boolean;
  errors: RowError[];
  /** Draft questions CHỈ có khi ok=true — đã qua isQuestionValid. */
  payloads?: unknown[];
}

export function validateImport(text: string, map: ColumnMap = DEFAULT_COLUMN_MAP): ValidateResult {
  const { records, headerErrors } = rowsToRecords(text, map);
  const errors: RowError[] = headerErrors.map((message) => ({ row: 1, message }));
  const payloads: unknown[] = [];
  for (const rec of records) {
    const built = buildQuestionFromRecord(rec);
    if ('error' in built) {
      errors.push(built.error);
      continue;
    }
    if (!isQuestionValid(built.payload)) {
      errors.push({ row: rec.row, message: 'payload không qua QuestionUnionSchema' });
      continue;
    }
    payloads.push(built.payload);
  }
  return { ok: errors.length === 0, errors, payloads: errors.length === 0 ? payloads : undefined };
}

// ── Api + hai mode ──────────────────────────────────────────────────────────

export type ImportJobStatus = 'queued' | 'processing' | 'done' | 'failed';

export interface ImportJob {
  jobId: string;
  status: ImportJobStatus;
  imported?: number;
  errors?: RowError[];
  error?: string;
}

export interface ExcelImportApi {
  /** POST rows — server xếp queue (g12) hoặc xử lý ngay (k10 sync backend). */
  importExcel(payload: { rows: unknown[]; mode: ExcelImportMode }): Promise<ImportJob>;
  importStatus(jobId: string): Promise<ImportJob>;
}

export interface ImportRunResult {
  mode: ExcelImportMode;
  ok: boolean;
  /** validate mode: lỗi client chặn TRƯỚC khi gọi api — không import gì. */
  errors?: RowError[];
  imported?: number;
  job?: ImportJob;
  /** validate mode + ok: payload questions đã qua isQuestionValid — wizard
   * mount vào content (queue mode server import trực tiếp — không có payload). */
  payloads?: unknown[];
}

/**
 * k10 behavior — validate inline: 1 lỗi → CHẲNG CÓ GÌ được import (api không
 * bao giờ được gọi khi errors ≠ ∅).
 */
export async function runValidateImport(
  api: ExcelImportApi,
  text: string,
  map: ColumnMap = DEFAULT_COLUMN_MAP,
): Promise<ImportRunResult> {
  const validation = validateImport(text, map);
  if (!validation.ok) {
    return { mode: 'validate', ok: false, errors: validation.errors };
  }
  const job = await api.importExcel({ rows: validation.payloads ?? [], mode: 'validate' });
  if (job.status === 'failed') {
    return { mode: 'validate', ok: false, errors: job.errors ?? [{ row: 0, message: job.error ?? 'import failed' }], job };
  }
  return {
    mode: 'validate',
    ok: true,
    imported: job.imported ?? (validation.payloads?.length ?? 0),
    job,
    payloads: validation.payloads,
  };
}

/**
 * g12 behavior — upload + poll: rows đi thẳng vào queue, client poll
 * importStatus tới done|failed. Server là bên validate (lỗi trả trong job).
 */
export async function runQueueImport(
  api: ExcelImportApi,
  text: string,
  opts: { intervalMs?: number; timeoutMs?: number; map?: ColumnMap; signal?: AbortSignal } = {},
): Promise<ImportRunResult> {
  const { intervalMs = 500, timeoutMs = 30_000, map = DEFAULT_COLUMN_MAP } = opts;
  const { records, headerErrors } = rowsToRecords(text, map);
  if (headerErrors.length > 0 || records.length === 0) {
    // header sai client vẫn chặn (không có gì để queue) — row-level để server
    return {
      mode: 'queue',
      ok: false,
      errors: headerErrors.length > 0
        ? headerErrors.map((message) => ({ row: 1, message }))
        : [{ row: 0, message: 'không có row nào để import' }],
    };
  }
  const start = await api.importExcel({ rows: records, mode: 'queue' });
  if (start.status === 'done' || start.status === 'failed') {
    return start.status === 'done'
      ? { mode: 'queue', ok: true, imported: start.imported ?? 0, job: start }
      : { mode: 'queue', ok: false, errors: start.errors ?? [{ row: 0, message: start.error ?? 'import failed' }], job: start };
  }
  const deadline = Date.now() + timeoutMs;
  let current = start;
  while (Date.now() < deadline) {
    if (opts.signal?.aborted) {
      return { mode: 'queue', ok: false, errors: [{ row: 0, message: 'aborted' }], job: current };
    }
    await sleep(intervalMs, opts.signal);
    current = await api.importStatus(start.jobId);
    if (current.status === 'done') {
      return { mode: 'queue', ok: true, imported: current.imported ?? 0, job: current };
    }
    if (current.status === 'failed') {
      return { mode: 'queue', ok: false, errors: current.errors ?? [{ row: 0, message: current.error ?? 'import failed' }], job: current };
    }
  }
  return { mode: 'queue', ok: false, errors: [{ row: 0, message: `timeout poll job ${start.jobId}` }], job: current };
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    const t = setTimeout(resolve, ms);
    signal?.addEventListener('abort', () => {
      clearTimeout(t);
      resolve();
    }, { once: true });
  });
}
