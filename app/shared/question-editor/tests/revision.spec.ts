// Revision + history diff — S3a-T3 Step 2 (revision history viewer model).
// Khóa: diff leaf-level ổn định; revert TẠO revision mới (không ghi đè — F24).
import { describe, expect, it } from 'vitest';

import {
  createRevision,
  diffSnapshots,
  diffWithPrevious,
  revertToRevision,
  type Revision,
} from '../src/revision';

describe('revision', () => {
  it('diffSnapshots: leaf-level, path dot + mảng [i], key sort ổn định', () => {
    const before = { title: 'P1', meta: { level: 'B2', duration: 20 }, qs: ['a', 'b'] };
    const after = { title: 'P1', meta: { level: 'C1', duration: 20 }, qs: ['a', 'c'] };
    expect(diffSnapshots(before, after)).toEqual([
      { path: 'meta.level', before: 'B2', after: 'C1' },
      { path: 'qs[1]', before: 'b', after: 'c' },
    ]);
  });

  it('diffSnapshots: thêm/xoá field + type khác nhau = 1 dòng', () => {
    expect(diffSnapshots({ a: 1 }, { a: 1, b: 2 })).toEqual([{ path: 'b', before: undefined, after: 2 }]);
    expect(diffSnapshots({ a: { b: 1 } }, { a: 'x' })).toEqual([
      { path: 'a', before: { b: 1 }, after: 'x' },
    ]);
    expect(diffSnapshots('same', 'same')).toEqual([]);
  });

  it('createRevision: n + status + snapshot JSON', () => {
    const r = createRevision({ n: 1, authorId: 'author-1', status: 'draft', snapshot: { v: 1 }, note: 'init' });
    expect(r).toMatchObject({ n: 1, authorId: 'author-1', status: 'draft', snapshot: { v: 1 }, note: 'init' });
    expect(r.id).toBeTruthy();
    expect(r.createdAt).toBeTruthy();
  });

  it('revertToRevision: KHÔNG ghi đè — tạo revision mới (draft) từ snapshot cũ', () => {
    const r1 = createRevision({ n: 1, authorId: 'a', status: 'draft', snapshot: { v: 1 } });
    const r2 = createRevision({ n: 2, authorId: 'a', status: 'draft', snapshot: { v: 2 } });
    const r3 = createRevision({ n: 3, authorId: 'a', status: 'draft', snapshot: { v: 3 } });
    const revisions: Revision<unknown>[] = [r1, r2, r3];
    const reverted = revertToRevision(revisions, r1, 'a');
    expect(reverted.n).toBe(4);
    expect(reverted.status).toBe('draft');
    expect(reverted.snapshot).toEqual({ v: 1 });
    expect(reverted.note).toMatch(/revert từ R1/);
    // snapshot cũ KHÔNG bị mutate (deep clone)
    expect(r1.snapshot).toEqual({ v: 1 });
    // dãy gốc vẫn 3 revision — revert là revision 4
    expect(revisions).toHaveLength(3);
  });

  it('diffWithPrevious: revision so với revision trước nó', () => {
    const r1 = createRevision({ n: 1, authorId: 'a', status: 'draft', snapshot: { v: 1 } });
    const r2 = createRevision({ n: 2, authorId: 'a', status: 'draft', snapshot: { v: 2 } });
    expect(diffWithPrevious([r1, r2], r2)).toEqual([{ path: 'v', before: 1, after: 2 }]);
    expect(diffWithPrevious([r1, r2], r1)).toEqual([]);
  });
});
