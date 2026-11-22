import type { ScorerKind } from './schema/semantics';

// ─────────────────────────────────────────────────────────────────────────────
// @wakii/question — renderer registry (S3a-T2 Step 1: registry thay switch)
//
// Thay chuỗi switch legacy: dispatch qua map, resolve-thiếu = THROW LOUD
// (legacy silent-default fallthrough là bug source — master plan D.2).
//
// T1 khóa surface {componentKey, scorerKind}; T2 cắm React component vào def:
// `Component` (responsive-first base) + `MobileComponent` (variant ĐẶC BIỆT —
// chỉ hợp lệ khi legacy mobile KHÁC interaction, vd drag→tap-select — policy
// S3a-T2 Step 3, verified questionMobileV2). `import type` — schema-only
// consumer (không đụng renderers) không kéo React vào runtime.
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Props chung của mọi renderer — `value`/`onChange` đúng shape `userAnswers`
 * (hoặc `userSequence`) của semantic trong schema → payload sẵn sàng cho
 * prepareDataForSubmit. Renderer tự narrow `question` về semantic của nó
 * (host đã qua `parseQuestion` nên shape được đảm bảo).
 */
export interface QuestionRendererProps {
  /** Question ĐÃ qua `parseQuestion` — shape theo semantic. */
  question: import('./schema/semantics').AnyQuestion;
  /** Giá trị hiện tại — shape `userAnswers` của semantic (controlled). */
  value: unknown;
  /** Emit đáp án mới — host lưu thẳng vào answers[uuid]. */
  onChange: (next: unknown) => void;
  /** Review/locked — chặn interaction, vẫn render lựa chọn hiện tại. */
  disabled?: boolean;
}

/** Component type lưu trong registry (generic-erased — renderer tự narrow). */
export type QuestionComponent = import('react').ComponentType<QuestionRendererProps>;

/** Định nghĩa 1 renderer đã đăng ký — component key + cách chấm + components. */
export interface RendererDef {
  /**
   * Key component trong `src/renderers/` — dùng để trace/lazy-load.
   * `resolveRenderer(id).componentKey` phải khớp file renderer.
   */
  componentKey: string;
  /** Mirror của `SemanticDef.scorerKind` — renderer biết payload chấm kiểu gì. */
  scorerKind: ScorerKind;
  /** Component responsive-first (base) — mọi renderer T2 đều có. */
  Component?: QuestionComponent;
  /**
   * Variant mobile khi legacy mobile KHÁC interaction (drag→tap-select —
   * policy S3a-T2 Step 3). KHÔNG đăng ký chỉ vì layout khác — layout giải
   * bằng CSS responsive trong Component base.
   */
  MobileComponent?: QuestionComponent;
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

/** Danh sách id đã đăng ký — dùng cho test coverage (12/12 renderer T2). */
export function registeredRendererIds(): string[] {
  return [...renderers.keys()].sort();
}
