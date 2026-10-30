import type { ScorerKind } from './schema/semantics';

// ─────────────────────────────────────────────────────────────────────────────
// @wakii/question — renderer registry (SURFACE cho S3a-T2)
//
// Thay chuỗi switch legacy: dispatch qua map, resolve-thiếu = THROW LOUD
// (legacy silent-default fallthrough là bug source — master plan D.2).
//
// T1 v1 chỉ khóa surface: KHÔNG renderer nào đăng ký sẵn. `src/renderers/`
// (Task 2) gọi `registerRenderer(rendererId, def)` lúc boot — `rendererId`
// khớp `SemanticDef.rendererId` trong `./schema/semantics.ts`.
// ─────────────────────────────────────────────────────────────────────────────

/** Định nghĩa 1 renderer đã đăng ký — component key + cách chấm của semantic. */
export interface RendererDef {
  /**
   * Key component trong `src/renderers/` (T2) — shell/remote dùng để
   * import/lazy-load đúng component. T1 giữ là string, không chạm React.
   */
  componentKey: string;
  /** Mirror của `SemanticDef.scorerKind` — renderer biết payload chấm kiểu gì. */
  scorerKind: ScorerKind;
}

const renderers = new Map<string, RendererDef>();

/** Đăng ký renderer cho 1 semantic/rendererId — gọi lúc boot từ `src/renderers/`. */
export function registerRenderer(id: string, def: RendererDef): void {
  renderers.set(id, def);
}

/** Resolve renderer theo id — thiếu thì throw loud (khác legacy silent default). */
export function resolveRenderer(id: string): RendererDef {
  const def = renderers.get(id);
  if (!def) throw new Error(`no renderer for ${id}`);
  return def;
}

/** Danh sách id đã đăng ký — dùng cho test coverage T2 (10/10 semantics). */
export function registeredRendererIds(): string[] {
  return [...renderers.keys()].sort();
}
