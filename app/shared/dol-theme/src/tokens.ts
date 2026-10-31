/**
 * dol-theme tokens — ported 1:1 from doltech design system (UI/UX parity mandate).
 * Sources: libs/ui/src/lib/figma/{Common/theme.tsx,Typography/v3,deviceBreakpoints.less},
 *          libs/ui/src/lib/antd/dol.theme.variables.less, figma/Layout/PageLayout.tsx.
 * Rule: visual parity = use these values; do NOT invent new ones.
 */

export const radius = {
  base: 8, // antd @border-radius-base + BaseButtonV2
  pill: 15, // BaseButtonV2 pill
  buttonV1: 12, // figma/Button V1
} as const;

export const font = {
  // Loaded from media.dolenglish.vn/PUBLIC/ASSETS/fonts/ in doltech.
  // Wakii: self-host Inter; others optional per-surface.
  familyPrimary: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
  familyNunito: "'Nunito', sans-serif",
  familyDolSansDisplay: "'Dol Sans Display', sans-serif",
  familyDolSansText: "'Dol Sans Text', sans-serif",
  weights: [400, 500, 600, 700, 800, 900] as const,
} as const;

/** styled-components media breakpoints — figma/Common/theme.tsx */
export const breakpoints = {
  tablet: '768px',
  desktop: '1366px',
  lgDesktop: '1920px',
} as const;

/** Less ramps — figma/deviceBreakpoints.less */
export const deviceRanges = {
  mobile: [320, 767] as const,
  lgMobile: [428, 767] as const,
  tablet: [768, 1279] as const,
  desktop: [1280, 1680] as const,
  lgDesktop: [1681, Infinity] as const,
};

/** LMS shell geometry — figma/Layout/PageLayout.tsx + figma/Topbar */
export const shellGeometry = {
  topbarHeight: 64, // fixed white topbar, shadow zIndex3
  sidebarWidth: 264, // grid-template-columns: 264px minmax(0,1fr)
  bodyBg: 'gray10', // token name in colorsV2
  examContentMaxWidth: 1016, // exam canvas single-column max width (Listening layout)
} as const;

/**
 * Typography variant system — figma/Typography/v3/ResponsiveTypography.tsx.
 * Variant string convention: "Weight/sizePx | lineHeightPx" e.g. "Bold/16px | 24px".
 */
export type TypographyVariant = string;

const WEIGHT_NAME_TO_VALUE: Record<string, number> = {
  Regular: 400,
  Medium: 500,
  SemiBold: 600,
  Bold: 700,
  ExtraBold: 800,
  Black: 900,
};

export interface ParsedTypography {
  fontWeight: number;
  fontSize: number;
  lineHeight: number;
}

export function parseTypographyVariant(variant: TypographyVariant): ParsedTypography {
  // e.g. "Bold/16px | 24px"
  const m = /^([A-Za-z]+)\/(\d+)px\s*\|\s*(\d+)px$/.exec(variant.trim());
  if (!m) throw new Error(`Invalid dol typography variant: "${variant}"`);
  const weight = WEIGHT_NAME_TO_VALUE[m[1]];
  if (!weight) throw new Error(`Unknown weight name: ${m[1]}`);
  return { fontWeight: weight, fontSize: Number(m[2]), lineHeight: Number(m[3]) };
}

/** Common variants seen across doltech exam + LMS surfaces (use verbatim). */
export const typography = {
  // Exam runner
  examHeadline: 'SemiBold/20px | 28px',
  examQuestion: 'Regular/16px | 24px',
  examQuestionBold: 'SemiBold/16px | 24px',
  timerValue: 'Bold/18px | 26px',
  // Result screen
  resultScore: 'Bold/28px | 36px',
  resultSection: 'SemiBold/16px | 24px',
  // LMS shell
  siderMenu: 'Medium/14px | 22px',
  siderMenuActive: 'SemiBold/14px | 22px',
  topbarTitle: 'SemiBold/16px | 24px',
} as const;

/** Semantic exam-canvas tokens (names mirror colorsV2 keys used by runner). */
export const examCanvas = {
  bg: 'neutral10', // gray10 canvas
  contentWidth: shellGeometry.examContentMaxWidth,
  borderColor: 'neutral20',
} as const;
