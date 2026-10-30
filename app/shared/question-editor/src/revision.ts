// ─────────────────────────────────────────────────────────────────────────────
// @wakii/question-editor — revision + history model (S3a-T3 Step 2)
//
// Legacy: revision mỗi lần save (F20/F24 — "revision.created", rollback KHÔNG
// ghi đè — revert tạo draft MỚI từ snapshot cũ). Model:
//   Revision { id, n, createdAt, authorId, note, status, snapshot }
// diff 2 revision = field-level walk (path ổn định, leaf so ===) — nguồn cho
// RevisionHistoryViewer (reviewer mở diff view → approve, Simulation B step 7).
// ─────────────────────────────────────────────────────────────────────────────

import type { ContentStatus } from './review-state';

export interface Revision<T = unknown> {
  id: string;
  /** Số thứ tự 1-based trong section — hiển thị "R2", "R5" (Simulation B step 9). */
  n: number;
  createdAt: string;
  authorId: string;
  note?: string;
  status: ContentStatus;
  /** Snapshot nội dung lúc save — JSON thuần, không hàm. */
  snapshot: T;
}

export interface FieldDiff {
  path: string;
  before: unknown;
  after: unknown;
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function leafEqual(a: unknown, b: unknown): boolean {
  return a === b;
}

/** So 2 snapshot bất kỳ — trả diff leaf-level, path dot-notation, mảng đánh
 * số `[i]`, thứ tự key ổn định (sort). before/after là GIÁ TRỊ leaf (không
 * object con) — viewer render trực tiếp. */
export function diffSnapshots(before: unknown, after: unknown, prefix = ''): FieldDiff[] {
  if (leafEqual(before, after)) return [];
  const aObj = isPlainObject(before);
  const bObj = isPlainObject(after);
  if (aObj && bObj) {
    const keys = [...new Set([...Object.keys(before), ...Object.keys(after)])].sort();
    const out: FieldDiff[] = [];
    for (const k of keys) {
      const p = prefix ? `${prefix}.${k}` : k;
      out.push(...diffSnapshots(before[k], after[k], p));
    }
    return out;
  }
  if (Array.isArray(before) && Array.isArray(after)) {
    const len = Math.max(before.length, after.length);
    const out: FieldDiff[] = [];
    for (let i = 0; i < len; i += 1) {
      out.push(...diffSnapshots(before[i], after[i], `${prefix}[${i}]`));
    }
    return out;
  }
  // leaf khác nhau hoặc type khác nhau — 1 dòng diff
  return [{ path: prefix || '$', before, after }];
}

export interface CreateRevisionInput<T> {
  n: number;
  authorId: string;
  status: ContentStatus;
  snapshot: T;
  note?: string;
  id?: string;
}

let revisionSeq = 0;
export function createRevision<T>(input: CreateRevisionInput<T>): Revision<T> {
  revisionSeq += 1;
  return {
    id: input.id ?? `rev-${Date.now().toString(36)}-${revisionSeq}`,
    n: input.n,
    createdAt: new Date().toISOString(),
    authorId: input.authorId,
    note: input.note,
    status: input.status,
    snapshot: input.snapshot,
  };
}

/**
 * Revert = KHÔNG ghi đè — tạo revision MỚI (draft) từ snapshot cũ (F24:
 * "KHÔNG ghi đè — an toàn theo thiết kế"). nextN = revisions.length + 1.
 */
export function revertToRevision<T>(
  revisions: ReadonlyArray<Revision<T>>,
  target: Revision<T>,
  actorId: string,
  note?: string,
): Revision<T> {
  return createRevision<T>({
    n: revisions.length + 1,
    authorId: actorId,
    status: 'draft',
    snapshot: structuredClone(target.snapshot),
    note: note ?? `revert từ R${target.n}`,
  });
}

/** Ghi chú diff cho 1 revision so với revision trước nó (history viewer row). */
export function diffWithPrevious<T>(
  revisions: ReadonlyArray<Revision<T>>,
  rev: Revision<T>,
): FieldDiff[] {
  const idx = revisions.findIndex((r) => r.id === rev.id);
  if (idx <= 0) return [];
  return diffSnapshots(revisions[idx - 1].snapshot, rev.snapshot);
}
