// ─────────────────────────────────────────────────────────────────────────────
// @wakii/question renderers — bits dùng chung giữa các renderer.
//
// Style: inline style + component @wakii/ui-kit — KHÔNG class tailwind ở đây.
// Lý do: renderers nằm trong fe-shared consumed QUA SOURCE, standalone-copy
// (convergence CI) không đảm bảo chạy tailwind scan qua app/shared — shared
// lib không được giả định css pipeline của app consume nó (ui-kit tự lo css
// của component kit qua `@wakii/ui-kit/styles/ui-kit.css`).
// ─────────────────────────────────────────────────────────────────────────────

import type { CSSProperties, ReactNode } from 'react';

/** Nhãn A B C… theo số (1-based) — style option-listing legacy (numberToABC). */
export function numberToABC(n: number): string {
  return String.fromCharCode(64 + n);
}

/** Nhãn số La Mã (I II III…) — matching heading/ending legacy dùng roman. */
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

/** Badge chữ nhật bo tròn hiển thị nhãn option (A / I / số). */
export function KeyBadge({ label, tone = 'default' }: { label: string; tone?: 'default' | 'primary' }) {
  const style: CSSProperties =
    tone === 'primary'
      ? { background: 'var(--wk-color-primary, #2563eb)', color: '#fff', borderColor: 'transparent' }
      : { background: 'var(--wk-color-s2, #f4f4f5)', color: 'var(--wk-color-ink, #18181b)' };
  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        minWidth: 22,
        height: 22,
        padding: '0 6px',
        borderRadius: 999,
        border: '1px solid var(--wk-color-line, #e4e4e7)',
        fontSize: 12,
        fontWeight: 600,
        lineHeight: 1,
        flexShrink: 0,
        ...style,
      }}
    >
      {label}
    </span>
  );
}

/** Content option — string hiển thị trần, AST Slate render paragraph đầu tiên. */
export function OptionContent({ content }: { content: unknown }) {
  if (content === null || content === undefined) return null;
  if (typeof content === 'string') return <span>{content}</span>;
  if (typeof content === 'number' || typeof content === 'boolean') return <span>{String(content)}</span>;
  // AST dạng Slate: [{type:'paragraph', children:[{text:'…'}]}] hoặc [{text:'…'}]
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

/** Upsert entry theo key trong list — bất biến (renderer value là state host). */
export function upsertBy<T>(list: T[], keyOf: (item: T) => string, item: T): T[] {
  const key = keyOf(item);
  const idx = list.findIndex((entry) => keyOf(entry) === key);
  if (idx === -1) return [...list, item];
  return [...list.slice(0, idx), item, ...list.slice(idx + 1)];
}

/** Bỏ entry theo key. */
export function removeBy<T>(list: T[], keyOf: (item: T) => string, key: string): T[] {
  return list.filter((entry) => keyOf(entry) !== key);
}

/** Layout hàng option chung (radio/checkbox/chip) — flex hàng, wrap trên hẹp. */
export const optionRowStyle: CSSProperties = {
  display: 'flex',
  alignItems: 'flex-start',
  gap: 8,
};

export const stackStyle: CSSProperties = { display: 'flex', flexDirection: 'column', gap: 8 };

/** Nhãn câu con (statement/blank) — dùng số thứ tự 1-based. */
export function ItemNumber({ n }: { n: number }) {
  return (
    <span style={{ fontWeight: 600, fontVariantNumeric: 'tabular-nums', minWidth: 24, flexShrink: 0 }}>
      {n}.
    </span>
  );
}

export function ContentText({ children }: { children: ReactNode }) {
  return <span style={{ color: 'var(--wk-color-ink2, #3f3f46)' }}>{children}</span>;
}
