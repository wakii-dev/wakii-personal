// lib/dolacademy-theme.ts — token bridge cho site dolacademy (port colorsV2
// doltech dùng bởi landing-dolacademy: LandingLayoutDefaultK12 + K12 landing/
// do-test/history UI + SharedFooterV2). Cùng pattern lib/theme-v2.ts (dictionary
// + grammar — KHÔNG sửa file có sẵn): giá trị đến từ @wakii/fe-shared/dol-theme
// colorsV2 (port 1:1 doltech colors-v2) — CẤM hardcode hex/rgba trong CSS site:
// mọi màu reference var(--dol2-*). Inject trong components/dolacademy-Layout.tsx.
import { colorsV2 } from '@wakii/fe-shared/dol-theme';

/** Cặp [tên token colorsV2, tên CSS variable] dùng bởi dolacademy styles. */
const TOKEN_MAP: Array<[keyof typeof colorsV2, string]> = [
  // Brand đỏ (primary — giữ hệ màu doltech, K12 dùng làm accent CTA)
  ['primary100', '--dol2-primary-100'],
  ['primary10', '--dol2-primary-10'],

  // Mặt nền + viền (neutral/gray/lightGray/black)
  ['gray10', '--dol2-gray-10'],
  ['gray20', '--dol2-gray-20'],
  ['gray40', '--dol2-gray-40'],
  ['gray60', '--dol2-gray-60'],
  ['gray100', '--dol2-gray-100'],
  ['gray180', '--dol2-gray-180'],
  ['lightGray60', '--dol2-light-gray-60'],
  ['lightGray100', '--dol2-light-gray-100'],
  ['black40', '--dol2-black-40'],
  ['black60', '--dol2-black-60'],
  ['black70', '--dol2-black-70'],
  ['black100', '--dol2-black-100'],
  ['neutral20', '--dol2-neutral-20'],
  ['neutral40', '--dol2-neutral-40'],
  ['neutral120', '--dol2-neutral-120'],
  ['neutral180', '--dol2-neutral-180'],

  // Trạng thái (kết quả làm bài: đúng/sai/bỏ qua + xanh K12)
  ['blue100', '--dol2-blue-100'],
  ['blue10', '--dol2-blue-10'],
  ['green100', '--dol2-green-100'],
  ['green20', '--dol2-green-20'],
  ['green10', '--dol2-green-10'],
  ['yellow100', '--dol2-yellow-100'],
  ['yellow40', '--dol2-yellow-40'],
  ['red100', '--dol2-red-100'],
  ['red10', '--dol2-red-10'],

  // Alpha trắng + bóng
  ['white20', '--dol2-white-20'],
  ['white80', '--dol2-white-80'],
  ['white100', '--dol2-white-100'],
  ['blackShadow4', '--dol2-black-shadow-4'],
];

export const dolacademyThemeCssVariables = `:root{${TOKEN_MAP.map(
  ([token, cssVar]) => `${cssVar}:${colorsV2[token]};`,
).join('')}}`;

export { colorsV2 };
