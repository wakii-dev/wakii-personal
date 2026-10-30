// QuestionRenderer — HOST thay toàn bộ chuỗi switch legacy (S3a-T2 Step 1):
// question → pickRendererId → resolveRenderer (LOUD khi thiếu, khác legacy
// silent-default fallthrough) → render Component (mobileVariant nếu hợp lệ).
import { useMediaQuery } from '@wakii/ui-kit';

import { resolveRenderer, type QuestionRendererProps } from '../registry';
import type { AnyQuestion } from '../schema/semantics';
import { astHasTable } from './slate-view';
import { registerAllRenderers } from './registerAll';

/** Breakpoint mobile — khớp convention ui-kit (useMediaQuery). */
export const MOBILE_QUERY = '(max-width: 768px)';

/**
 * Chọn rendererId cho 1 question đã parse:
 * - mặc định = `SEMANTICS[semantic].rendererId` (= semantic id, T1);
 * - text-blank có blank định vị (x+y) → `diagram-label`;
 * - text-blank có bảng trong AST → `table-completion`.
 */
export function pickRendererId(question: AnyQuestion): string {
  if (question.semantic === 'text-blank') {
    if (question.blanks.some((b) => typeof b.x === 'number' && typeof b.y === 'number')) {
      return 'diagram-label';
    }
    if (astHasTable(question.editorValue)) return 'table-completion';
  }
  return question.semantic;
}

/** Props host — mở rộng QuestionRendererProps với override mobile. */
export interface QuestionHostProps extends QuestionRendererProps {
  /** Ép dùng MobileComponent (parity harness / host tự detect thiết bị). */
  forceMobile?: boolean;
}

export function QuestionRenderer(props: QuestionHostProps) {
  const { question, forceMobile } = props;
  registerAllRenderers(); // idempotent — host tự đảm bảo registry đầy trước resolve
  const rendererId = pickRendererId(question);
  const def = resolveRenderer(rendererId); // loud-fail — KHÔNG silent default
  const preferMobile = useMediaQuery(MOBILE_QUERY);
  const Component =
    def.MobileComponent && (forceMobile || preferMobile) ? def.MobileComponent : def.Component;
  if (!Component) {
    // Surface có nhưng component chưa cắm — chỉ xảy ra với registry schema-only
    throw new Error(`renderer ${rendererId} chưa cắm Component`);
  }
  return (
    <Component
      question={question}
      value={props.value}
      onChange={props.onChange}
      disabled={props.disabled}
    />
  );
}
