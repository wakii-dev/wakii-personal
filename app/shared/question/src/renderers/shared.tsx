// ─────────────────────────────────────────────────────────────────────────────
// @wakii/question renderers — bits dùng chung giữa các renderer (S3a-T2b parity).
//
// Nguồn UI/UX: doltech (READ-ONLY) — libs/domains/ielts-test/src/ui/{questions,
// questionsV2,questionMobileV2} + libs/ui/src/lib/figma/* — interaction + layout
// + affordance 1:1, màu port sang @wakii/ui-kit tokens (Q bên dưới; fallback hex
// để standalone-copy chạy khi tokens.css chưa nạp).
//
// Style: inline style + 1 stylesheet nhỏ inject idempotent (`ensureStyles`) cho
// các state KHÔNG diễn đạt được bằng inline style (:hover, :focus, media
// query). Không tailwind — fe-shared consumed QUA SOURCE, standalone-copy không
// đảm bảo css pipeline scan qua app/shared.
// ─────────────────────────────────────────────────────────────────────────────

import type { CSSProperties, ReactNode } from 'react';
import { useEffect, useId, useRef, useState } from 'react';

/** doltech role → @wakii/ui-kit token (tokens.css 2.x — antd look). */
export const Q = {
  accent: 'var(--accent, #1677ff)', // doltech blue100
  accentHi: 'var(--accent-hi, #4096ff)', // doltech blue40/60 (hover viền)
  tint: 'var(--alert-info-bg, #e6f4ff)', // doltech blue5/blue10 (selected bg)
  surface: 'var(--c-s1, #ffffff)', // doltech white100
  surfaceAlt: 'var(--c-s3, #fafafa)', // doltech gray10/neutral5/10 (hover bg)
  ink: 'var(--ink, rgba(0, 0, 0, 0.88))', // doltech black100/neutralPrimary
  ink2: 'var(--ink2, rgba(0, 0, 0, 0.65))', // doltech neutral120/black60
  ink3: 'var(--ink3, rgba(0, 0, 0, 0.45))', // doltech neutralSecondary/gray100
  ink4: 'var(--ink4, rgba(0, 0, 0, 0.25))', // doltech neutral40/60 (viền control)
  line: 'var(--line, #e2e5ea)', // doltech neutral20 (viền card)
  danger: 'var(--st-fail, #ff4d4f)', // doltech red100
  dangerTint: 'var(--alert-error-bg, #fff2f0)', // doltech red10
  r1: 'var(--r-1, 6px)',
  r2: 'var(--r-2, 8px)',
  r3: 'var(--r-3, 12px)',
  rPill: 'var(--r-pill, 9999px)',
  shadowLift: 'var(--shadow-lift, 0 4px 12px -2px rgba(0,0,0,0.06), 0 2px 4px -2px rgba(0,0,0,0.04))',
} as const;

// ── Stylesheet injected (hover/focus/media — inline style không diễn đạt được) ─

export const QUESTION_STYLES_ID = 'wkq-question-styles';

/** CSS doltech-port: hover/selected/focus + responsive — class `wkq-*`. */
export const QUESTION_STYLES_CSS = `
.wkq-option-row{transition:background-color 150ms ease-out;cursor:pointer;}
.wkq-option-row:hover{background:${Q.surfaceAlt};}
.wkq-option-row.selected{background:${Q.tint};}
.wkq-circle{transition:border-color 150ms ease-out;}
.wkq-option-row:hover .question-radio,.wkq-option-row:hover .question-checkbox{border-color:${Q.ink};}
.wkq-blank-input{transition:border-color 150ms ease-out;}
.wkq-blank-input:focus{outline:none;border-bottom-color:${Q.accent};}
.wkq-pill{transition:all 150ms ease-out;}
.wkq-pill:hover{border-color:${Q.ink3} !important;box-shadow:${Q.shadowLift};}
.wkq-pill.open{border-color:${Q.accentHi} !important;}
/* × gỡ đáp án — doltech RemoveItem chỉ hiện trên hover; ở đây giữ clickable
 * cho a11y/keyboard (opacity thấp ở rest, đậm trên hover — cùng affordance). */
.wkq-remove{opacity:0.45;transition:opacity 150ms ease-out;}
.wkq-pill.answered:hover .wkq-remove,.wkq-spot-inner.answered:hover .wkq-remove,.wkq-remove:focus-visible{opacity:1;}
.wkq-cell{transition:border-color 150ms ease-out;cursor:pointer;}
.wkq-cell:hover,.wkq-cell.item-hovered{border-color:${Q.accentHi} !important;}
.wkq-cell.selected{border-color:${Q.accent} !important;}
.wkq-cell.selected .wkq-cell-check{background:${Q.tint};}
.wkq-sort-row{transition:all 150ms ease-out;cursor:grab;user-select:none;}
.wkq-sort-row:hover{background:${Q.surfaceAlt};}
.wkq-opt-card{transition:all 150ms ease-out;cursor:pointer;}
.wkq-opt-card:hover:not(.selected){background:${Q.surfaceAlt};border-color:${Q.ink3};}
.wkq-opt-card.selected{background:${Q.tint};border-color:${Q.accent};}
.wkq-cat{transition:all 100ms ease-out;cursor:pointer;}
.wkq-cat:hover:not(.selected){border-color:${Q.ink3};}
.wkq-cat.selected{border-color:${Q.accent};}
.wkq-cat-grid{display:grid;grid-auto-flow:column;grid-auto-columns:min(344px,80vw);gap:12px;overflow-x:auto;}
@media (min-width:960px){.wkq-cat-grid{grid-auto-flow:row;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px;overflow-x:visible;}}
.wkq-sort-row{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;column-gap:16px;}
.wkq-sort-row .wkq-drag-icon{order:2;}
.wkq-sort-row .wkq-sort-text{order:1;}
@media (min-width:744px){.wkq-sort-row{grid-template-columns:auto minmax(0,1fr);column-gap:6px;}.wkq-sort-row .wkq-drag-icon{order:1;}.wkq-sort-row .wkq-sort-text{order:2;}}
.wkq-spot-inner{cursor:grab;}
.wkq-spot-inner.over{background:${Q.tint};border:1px dashed ${Q.accent} !important;}
.wkq-panel-label{letter-spacing:0.02em;}
`;

/** Inject stylesheet 1 lần (idempotent — renderer gọi trong body, an toàn SSR-ish). */
export function ensureStyles(): void {
  if (typeof document === 'undefined') return;
  if (document.getElementById(QUESTION_STYLES_ID)) return;
  const el = document.createElement('style');
  el.id = QUESTION_STYLES_ID;
  el.setAttribute('data-wkq', '1');
  el.textContent = QUESTION_STYLES_CSS;
  document.head.appendChild(el);
}

// ── Nhãn ─────────────────────────────────────────────────────────────────────

/** Nhãn A B C… theo số (1-based) — doltech numberToABC (@doltech/utils/lib/text). */
export function numberToABC(n: number): string {
  return String.fromCharCode(64 + n);
}

/** Nhãn số La Mã (I II III…) — matching heading doltech dùng roman. */
export function numberToRoman(n: number): string {
  const table: Array<[number, string]> = [
    [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I'],
  ];
  let rest = n;
  let out = '';
  for (const [value, symbol] of table) {
    while (rest >= value) {
      out += symbol;
      rest -= value;
    }
  }
  return out;
}

// ── Content option ───────────────────────────────────────────────────────────

/** Content option — string hiển thị trần, AST Slate render text gộp. */
export function OptionContent({ content }: { content: unknown }) {
  if (content === null || content === undefined) return null;
  if (typeof content === 'string') return <span>{content}</span>;
  if (typeof content === 'number' || typeof content === 'boolean') return <span>{String(content)}</span>;
  const firstText = firstTextOf(content);
  return <span>{firstText}</span>;
}

function firstTextOf(value: unknown): string {
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) return value.map(firstTextOf).join('');
  if (value && typeof value === 'object') {
    const node = value as Record<string, unknown>;
    if (typeof node.text === 'string') return node.text;
    if (Array.isArray(node.children)) return firstTextOf(node.children);
  }
  return '';
}

/** Text 14/20 medium — doltech ResponsiveTypography medium/14-20. */
export const text14: CSSProperties = { fontSize: 14, lineHeight: '20px', fontWeight: 500, color: Q.ink };
/** Text 14/20 semi-bold — doltech semi-bold/14-20. */
export const text14Bold: CSSProperties = { fontSize: 14, lineHeight: '20px', fontWeight: 600, color: Q.ink };

// ── Layout chung ─────────────────────────────────────────────────────────────

export const stackStyle: CSSProperties = { display: 'flex', flexDirection: 'column', gap: 8 };

/**
 * Card chrome — doltech bọc MỌI question V2 trong card: nền trắng, radius 16,
 * padding `16px 12px` (mobile) / `20px 16px` (≥769px), border 1px neutral20
 * (SingleAnswer/MultipleAnswer Container, NoteCompletion Main, CompletionWithHint
 * ContentBox, DiagramLabelCompletion Main…).
 */
export function QuestionCard({
  children,
  mobile,
  pad = true,
  testId,
}: {
  children: ReactNode;
  mobile?: boolean;
  pad?: boolean;
  testId?: string;
}) {
  return (
    <div
      data-testid={testId}
      style={{
        background: Q.surface,
        borderRadius: 16,
        borderWidth: 1, borderStyle: 'solid', borderColor: Q.line,
        padding: pad ? (mobile ? '16px 12px' : '20px 16px') : 4,
        display: 'flex',
        flexDirection: 'column',
        gap: 12,
      }}
    >
      {children}
    </div>
  );
}

/**
 * Chip số thứ tự câu — doltech QuestionV2 withDot: số bold accent + "." accent
 * nhạt (libs/ui/src/lib/figma/Question/QuestionV2.tsx).
 */
export function QuestionNo({ no }: { no: number | string }) {
  return (
    <span className="question-wrapper" style={{ display: 'inline-flex', alignItems: 'baseline', gap: 2, flexShrink: 0 }}>
      <span style={{ fontSize: 14, fontWeight: 700, lineHeight: '20px', color: Q.accent }}>{no}</span>
      <span style={{ fontSize: 14, fontWeight: 700, lineHeight: '20px', color: Q.accentHi }}>.</span>
    </span>
  );
}

/**
 * Circle radio — doltech QuestionRadio (libs/ui/src/lib/figma/CircleText/
 * QuestionRadio.tsx): vỏ 18px viền 1px, ruột 16px; selected → ruột đặc accent,
 * viền accent. Giữ nguyên class legacy `question-radio selected` để assert 1:1.
 */
export function CircleRadio({ selected }: { selected: boolean }) {
  return (
    <span
      className={`question-radio${selected ? ' selected' : ''}`}
      style={{
        padding: 1,
        borderRadius: Q.rPill,
        borderWidth: 1, borderStyle: 'solid', borderColor: selected ? Q.accent : Q.ink4,
        background: Q.surface,
        display: 'inline-flex',
        flexShrink: 0,
        boxSizing: 'border-box',
      }}
    >
      <span
        className="question-radio-circle"
        style={{
          width: 16,
          height: 16,
          borderRadius: Q.rPill,
          background: selected ? Q.accent : Q.surface,
        }}
      />
    </span>
  );
}

/**
 * Circle checkbox — doltech QuestionCheckbox: vuông 16px radius 6, selected →
 * nền accent + tick trắng. Class legacy `question-checkbox selected`.
 */
export function CircleCheckbox({ selected }: { selected: boolean }) {
  return (
    <span
      className={`question-checkbox${selected ? ' selected' : ''}`}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: 16,
        height: 16,
        borderRadius: 6,
        border: selected ? 'none' : `1px solid ${Q.ink4}`,
        background: selected ? Q.accent : Q.surface,
        color: '#fff',
        fontSize: 12,
        lineHeight: 1,
        flexShrink: 0,
        boxSizing: 'border-box',
      }}
    >
      {selected ? '✓' : ''}
    </span>
  );
}

/**
 * Node đáp án tròn — doltech QuestionItemAnswerNode type="selected" fillColor:
 * 24px tròn, nền accent, chữ trắng semi-bold 12-16 (letter A/B/C trên chip
 * đáp án đã điền).
 */
export function AnswerNode({ label }: { label: string }) {
  return (
    <span
      className={`question-item-answer-node selected fill-color${label.length > 2 ? ' exceed-length-text' : ''}`}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        minWidth: 24,
        height: 24,
        padding: label.length > 2 ? '0 6px' : undefined,
        borderRadius: Q.rPill,
        background: Q.accent,
        color: '#fff',
        fontSize: 12,
        fontWeight: 600,
        lineHeight: '16px',
        flexShrink: 0,
        userSelect: 'none',
      }}
    >
      {label}
    </span>
  );
}

/** Icon kéo (drag handle) — doltech IconSystemV2CourseDragDragableDragAndDrop 24px. */
export function DragGlyph({ size = 24 }: { size?: number }) {
  return (
    <span
      className="wkq-drag-icon"
      aria-hidden="true"
      style={{ fontSize: size, lineHeight: 1, color: Q.ink3, flexShrink: 0, userSelect: 'none' }}
    >
      ⠿
    </span>
  );
}

/** Chip option kéo được (bank) — doltech OptionContentDraggable Item: viền
 * dashed 1px, radius 12, padding `4px 10px 4px 4px`, gap 6, drag icon + text. */
export function BankChipStyle(selected: boolean): CSSProperties {
  return {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 6,
    padding: '4px 10px 4px 4px',
    borderRadius: Q.r3,
    borderWidth: 1, borderStyle: 'dashed', borderColor: selected ? Q.accent : Q.ink4,
    background: selected ? Q.tint : Q.surface,
    opacity: selected ? 0 : 1,
  };
}

/**
 * Hàng option radio/checkbox — doltech QuestionItemSingleChoiceAnswerV2
 * (class `single-choice`): grid `max-content minmax(0,1fr)` gap 12, padding
 * `4px 8px`, radius 12; hover nền xám + selected nền tint (stylesheet wkq-*).
 */
export function OptionRow({
  selected,
  circle,
  children,
  disabled,
  onSelect,
  as,
}: {
  selected: boolean;
  circle: ReactNode;
  children: ReactNode;
  disabled?: boolean;
  onSelect: () => void;
  /** 'label' bọc input radio/checkbox thật (a11y) — mặc định div onClick. */
  as?: 'label';
}) {
  const Tag = as ?? 'div';
  return (
    <Tag
      className={`single-choice wkq-option-row${selected ? ' selected' : ''}`}
      onClick={disabled ? undefined : onSelect}
      aria-disabled={disabled || undefined}
      style={{
        display: 'grid',
        gridTemplateColumns: 'max-content minmax(0, 1fr)',
        alignItems: 'center',
        columnGap: 12,
        padding: '4px 8px',
        borderRadius: 12,
        background: Q.surface,
        cursor: disabled ? 'default' : 'pointer',
        position: 'relative',
      }}
    >
      {circle}
      <span style={text14}>{children}</span>
    </Tag>
  );
}

// ── Popover chọn option (thay dropdown native — doltech DropOrSelect/DolPopover) ─

/** Panel option — doltech DropdownContent: min-width 220, radius 12, viền,
 * shadow, padding 8, header "N OPTIONS" + OptionSelectItem rows. */
export const OptionPanelStyle: CSSProperties = {
  position: 'absolute',
  zIndex: 30,
  minWidth: 220,
  padding: 8,
  display: 'grid',
  gap: 8,
  borderRadius: Q.r3,
  borderWidth: 1, borderStyle: 'solid', borderColor: Q.ink4,
  background: Q.surface,
  boxShadow: Q.shadowLift,
};

/**
 * OptionSelectItem — doltech OptionSelectItem: pill viền dashed radius 12,
 * padding `4px 8px 4px 4px`, gap 8; selected → dashed accent. role="option"
 * (a11y wakii — doltech dùng div trần).
 */
export function OptionSelectItem({
  index,
  text,
  selected,
  disabled,
  onSelect,
}: {
  index: number;
  /** content option (string | AST Slate) — render qua OptionContent. */
  text: unknown;
  selected: boolean;
  disabled?: boolean;
  onSelect: () => void;
}) {
  return (
    <div
      role="option"
      aria-selected={selected}
      aria-disabled={disabled || undefined}
      onClick={disabled ? undefined : onSelect}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        padding: '4px 8px 4px 4px',
        borderRadius: Q.r3,
        borderWidth: 1, borderStyle: 'dashed', borderColor: selected ? Q.accent : Q.line,
        background: Q.surface,
        cursor: disabled ? 'not-allowed' : 'pointer',
        opacity: disabled ? 0.4 : 1,
      }}
    >
      <AnswerNode label={numberToABC(index + 1)} />
      <span style={text14}>
        <OptionContent content={text} />
      </span>
    </div>
  );
}

/** Hook popover: mở/đóng + click-away (doltech DolPopover trigger click). */
export function usePopover<T extends HTMLElement = HTMLSpanElement>() {
  const [open, setOpen] = useState(false);
  const ref = useRef<T | null>(null);
  const id = useId();
  useEffect(() => {
    if (!open) return;
    function onDown(e: PointerEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false);
    }
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);
  return { open, setOpen, ref, id };
}
