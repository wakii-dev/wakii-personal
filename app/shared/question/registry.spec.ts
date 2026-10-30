import { describe, it, expect, beforeEach } from 'vitest';
import { registerRenderer, resolveRenderer, registeredRendererIds } from './src/registry';
import { SEMANTIC_IDS, type SemanticId } from './src/schema/semantics';

// Registry surface cho S3a-T2 — T1 chỉ khóa contract: register/resolve/loud-fail.
// Map là module-level nên mỗi test dùng rendererId riêng (không cần reset API).
describe('renderer registry (surface cho T2)', () => {
  it('registerRenderer → resolveRenderer trả đúng def', () => {
    registerRenderer('single-choice', { componentKey: 'SingleChoice', scorerKind: 'exact' });
    expect(resolveRenderer('single-choice')).toEqual({
      componentKey: 'SingleChoice',
      scorerKind: 'exact',
    });
  });

  it('resolveRenderer id lạ → throw loud (khác legacy silent default fallthrough)', () => {
    expect(() => resolveRenderer('khong-ton-tai')).toThrow('no renderer for khong-ton-tai');
  });

  it('registeredRendererIds sort + không trùng khi re-register (overwrite)', () => {
    registerRenderer('drag-pair', { componentKey: 'DragPair', scorerKind: 'exact' });
    registerRenderer('drag-pair', { componentKey: 'DragPairV2', scorerKind: 'exact' });
    const ids = registeredRendererIds();
    expect(ids).toEqual([...new Set(ids)].sort());
    expect(resolveRenderer('drag-pair').componentKey).toBe('DragPairV2');
  });

  it('mỗi semantic id đều là rendererId hợp lệ cho T2 đăng ký (10/10)', () => {
    const semanticIds: readonly SemanticId[] = SEMANTIC_IDS;
    expect(semanticIds).toHaveLength(10);
    for (const id of semanticIds) registerRenderer(`spec:${id}`, { componentKey: id, scorerKind: 'exact' });
    for (const id of semanticIds) expect(resolveRenderer(`spec:${id}`).componentKey).toBe(id);
  });
});
