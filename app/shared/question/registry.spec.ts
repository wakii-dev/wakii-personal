import { describe, it, expect } from 'vitest';
import {
  registerRenderer,
  resolveRenderer,
  registeredRendererIds,
  type RendererDef,
} from './src/registry';
import { SEMANTIC_IDS, SEMANTICS } from './src/schema/semantics';
import { registerAllRenderers } from './src/renderers/registerAll';

// Registry contract S3a-T2: surface T1 (register/resolve/loud-fail) + def mở
// rộng với Component/MobileComponent. Map là module-level nên test dùng id
// riêng (`spec:` prefix) để không đụng renderer đã đăng ký.
describe('renderer registry (surface)', () => {
  it('registerRenderer → resolveRenderer trả đúng def (kèm Component)', () => {
    const def: RendererDef = {
      componentKey: 'SpecSingle',
      scorerKind: 'exact',
      Component: () => null,
    };
    registerRenderer('spec:single', def);
    expect(resolveRenderer('spec:single')).toEqual(def);
  });

  it('resolveRenderer id lạ → throw loud (khác legacy silent default fallthrough)', () => {
    expect(() => resolveRenderer('khong-ton-tai')).toThrow('no renderer for khong-ton-tai');
  });

  it('re-register (overwrite) — id cuối thắng', () => {
    registerRenderer('spec:overwrite', {
      componentKey: 'A',
      scorerKind: 'exact',
      Component: () => null,
    });
    registerRenderer('spec:overwrite', {
      componentKey: 'B',
      scorerKind: 'exact',
      Component: () => null,
    });
    expect(resolveRenderer('spec:overwrite').componentKey).toBe('B');
  });

  it('MobileComponent là OPT-IN — def không có vẫn hợp lệ (responsive-first base)', () => {
    registerRenderer('spec:no-mobile', {
      componentKey: 'X',
      scorerKind: 'exact-set',
      Component: () => null,
    });
    expect(resolveRenderer('spec:no-mobile').MobileComponent).toBeUndefined();
  });
});

describe('12 renderer T2 (registerAllRenderers)', () => {
  registerAllRenderers(); // idempotent — index barrel cũng gọi

  it('đủ 12 id: 10 semantics + 2 variant S5 (table-completion, diagram-label)', () => {
    const ids = registeredRendererIds();
    const expected = [...SEMANTIC_IDS, 'table-completion', 'diagram-label'].sort();
    for (const id of expected) expect(ids).toContain(id);
    expect(ids.filter((id) => expected.includes(id))).toHaveLength(12);
  });

  it('scorerKind mirror đúng SEMANTICS — không thể lệch schema', () => {
    for (const id of SEMANTIC_IDS) {
      expect(resolveRenderer(id).scorerKind).toBe(SEMANTICS[id].scorerKind);
    }
    expect(resolveRenderer('table-completion').scorerKind).toBe(SEMANTICS['text-blank'].scorerKind);
    expect(resolveRenderer('diagram-label').scorerKind).toBe(SEMANTICS['text-blank'].scorerKind);
  });

  it('mỗi def đều cắm Component; CHỈ drag-pair có MobileComponent (policy Step 3)', () => {
    const ids = [...SEMANTIC_IDS, 'table-completion', 'diagram-label'];
    for (const id of ids) {
      const def = resolveRenderer(id);
      expect(def.Component, `Component của ${id}`).toBeDefined();
    }
    const withMobile = ids.filter((id) => resolveRenderer(id).MobileComponent);
    expect(withMobile).toEqual(['drag-pair']);
  });

  it('gọi registerAllRenderers lần 2 không nhân bản/dup id (idempotent)', () => {
    registerAllRenderers();
    const ids = registeredRendererIds().filter(
      (id) => !id.startsWith('spec:'),
    );
    expect(new Set(ids).size).toBe(ids.length);
  });
});

// ── 5 variant port doltech modules (student-do-test-questions) ───────────────
// Cùng pattern table-completion/diagram-label: presentation variant của semantic
// gốc — scorerKind mirror, KHÔNG thêm semantic mới (registry READ-ONLY extend).
describe('5 variant doltech modules (port đợt 2)', () => {
  registerAllRenderers();

  it('đủ 5 id variant: matching-drag-drop, drag-out, flow-chart, flow-chart-drag-drop, drag-in-gap-fill', () => {
    const ids = registeredRendererIds();
    for (const id of [
      'matching-drag-drop',
      'drag-out',
      'flow-chart',
      'flow-chart-drag-drop',
      'drag-in-gap-fill',
    ]) {
      expect(ids).toContain(id);
    }
  });

  it('scorerKind mirror semantic gốc — không thể lệch schema', () => {
    expect(resolveRenderer('matching-drag-drop').scorerKind).toBe(
      SEMANTICS['select-per-statement'].scorerKind,
    );
    expect(resolveRenderer('drag-out').scorerKind).toBe(
      SEMANTICS['select-per-statement'].scorerKind,
    );
    expect(resolveRenderer('flow-chart').scorerKind).toBe(SEMANTICS['text-blank'].scorerKind);
    expect(resolveRenderer('drag-in-gap-fill').scorerKind).toBe(SEMANTICS['text-blank'].scorerKind);
    expect(resolveRenderer('flow-chart-drag-drop').scorerKind).toBe(
      SEMANTICS['select-into-blank'].scorerKind,
    );
  });

  it('mỗi def cắm Component; không renderer mới nào có MobileComponent (policy Step 3)', () => {
    for (const id of [
      'matching-drag-drop',
      'drag-out',
      'flow-chart',
      'flow-chart-drag-drop',
      'drag-in-gap-fill',
    ]) {
      const def = resolveRenderer(id);
      expect(def.Component, `Component của ${id}`).toBeDefined();
      expect(def.MobileComponent, `MobileComponent của ${id}`).toBeUndefined();
    }
  });

  it('componentKey khớp file renderer (trace — resolveRenderer contract)', () => {
    expect(resolveRenderer('matching-drag-drop').componentKey).toBe('MatchingDragDrop');
    expect(resolveRenderer('drag-out').componentKey).toBe('DragOut');
    expect(resolveRenderer('flow-chart').componentKey).toBe('FlowChart');
    expect(resolveRenderer('flow-chart-drag-drop').componentKey).toBe('FlowChartDragDrop');
    expect(resolveRenderer('drag-in-gap-fill').componentKey).toBe('DragInGapFill');
  });
});
