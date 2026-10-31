// referral-tokens.ts — helpers style khu referral portal (port doltech
// ResponsiveTypography v3 + css-style utils; mirror components/lms/lms-tokens.ts
// nhưng SELF-CONTAINED theo scope guard HOI-12 — không import chéo khu lms).
// Quy tắc: màu 100% từ colorsV2 (@wakii/fe-shared/dol-theme) — KHÔNG hardcode hex.
import type { CSSProperties } from 'react';
import { colorsV2 } from '@wakii/fe-shared/dol-theme';

/** Map weight-name doltech → số (mirror ResponsiveTypography v3). */
const DOL_WEIGHTS: Record<string, number> = {
  regular: 400,
  medium: 500,
  'semi-bold': 600,
  bold: 700,
};

/** "semi-bold/14-20" → { fontWeight: 600, fontSize: 14, lineHeight: 20 }. */
export function parseDolVariant(variant: string): {
  fontWeight: number;
  fontSize: number;
  lineHeight: number;
} {
  const m = /^([a-z-]+)\/(\d+)-(\d+)$/.exec(variant.trim());
  if (!m || !DOL_WEIGHTS[m[1]]) {
    throw new Error(`Invalid dol variant: "${variant}"`);
  }
  return { fontWeight: DOL_WEIGHTS[m[1]], fontSize: Number(m[2]), lineHeight: Number(m[3]) };
}

/** Style chữ doltech: variant + color là KEY colorsV2 (vd 'gray120'). */
export function dolTextStyle(variant: string, color?: keyof typeof colorsV2): CSSProperties {
  const { fontWeight, fontSize, lineHeight } = parseDolVariant(variant);
  return {
    fontWeight,
    fontSize,
    lineHeight: `${lineHeight}px`,
    margin: 0,
    ...(color ? { color: colorsV2[color] } : {}),
  };
}

/** flexGap doltech — CSSProperties form. */
export function flexGap(gap: number): CSSProperties {
  return { display: 'flex', gap: `${gap}px` };
}

/** verticalSpace doltech — stack dọc theo gap (grid auto-rows max-content). */
export function verticalSpace(gap: number): CSSProperties {
  return {
    display: 'grid',
    gridAutoRows: 'max-content',
    rowGap: `${gap}px`,
  };
}

/** Card trắng radius 20 của trang manage doltech (StatisticCard/Banner nền). */
export function dolCard(radius = 20): CSSProperties {
  return {
    borderRadius: radius,
    backgroundColor: colorsV2.neutral0,
  };
}

/** Input solid doltech (InputSolid): nền neutral10, radius 8, border focus primary. */
export const dolInputStyle: CSSProperties = {
  width: '100%',
  border: 'none',
  outline: 'none',
  borderRadius: 8,
  backgroundColor: colorsV2.neutral10,
  padding: '10px 14px',
  color: colorsV2.black100,
  fontFamily: 'inherit',
};

export { colorsV2 };
