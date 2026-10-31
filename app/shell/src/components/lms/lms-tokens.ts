// lms-tokens.ts — helpers style chung cho khu LMS (port doltech).
// doltech dùng styled-components + ResponsiveTypography variant "weight/size-line"
// (vd "semi-bold/14-20"). Wakii: parse variant → CSSProperties inline, màu bắt buộc
// từ colorsV2 (@wakii/fe-shared/dol-theme) — KHÔNG hardcode màu trong khu LMS.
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

/** flexGap của doltech (@doltech/utils flexGap) — CSSProperties form. */
export function flexGap(gap: number): CSSProperties {
  return { display: 'flex', gap: `${gap}px` };
}

/** verticalSpace của doltech — stack dọc theo gap (grid auto-rows max-content). */
export function verticalSpace(gap: number): CSSProperties {
  return {
    display: 'grid',
    gridAutoRows: 'max-content',
    rowGap: `${gap}px`,
  };
}

/** dot-divider giữa các meta text (DotDivider doltech). */
export function dotDivider(color: keyof typeof colorsV2 = 'gray40'): CSSProperties {
  return {
    width: 3,
    height: 3,
    borderRadius: '50%',
    backgroundColor: colorsV2[color],
    flexShrink: 0,
  };
}

/** Box tròn chứa icon 48px (IconWrapper pattern doltech). */
export function iconBoxWrapper(bg: keyof typeof colorsV2): CSSProperties {
  return {
    width: 48,
    height: 48,
    borderRadius: 12,
    backgroundColor: colorsV2[bg],
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  };
}

/** Card trắng chung của dashboard (padding/radius/shadow doltech). */
export function dolCard(padding = 20): CSSProperties {
  return {
    padding,
    borderRadius: 16,
    backgroundColor: colorsV2.white100,
  };
}

/** Tiêu đề section home (SectionInfoHomeLayout doltech): semi-bold/14-20 gray120 uppercase. */
export const SECTION_TITLE_STYLE: CSSProperties = {
  ...dolTextStyle('semi-bold/14-20', 'gray120'),
  textTransform: 'uppercase',
};

export { colorsV2 };
