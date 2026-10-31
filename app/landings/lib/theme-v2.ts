// lib/theme-v2.ts — token bridge mở rộng cho 2 landing site dictionary + grammar
// (bổ sung cho lib/theme.ts của blog — KHÔNG sửa file có sẵn). Giá trị đến từ
// @wakii/fe-shared/dol-theme colorsV2 (port 1:1 doltech colors-v2) — CẤM hardcode
// hex/rgba trong CSS site: mọi màu reference var(--dol2-*). Inject kèm stylesheet
// site trong layout của từng site (components/dictionary-Layout, grammar-Layout).
import { colorsV2 } from '@wakii/fe-shared/dol-theme';

/** Cặp [tên token colorsV2, tên CSS variable] dùng bởi dictionary/grammar styles. */
const TOKEN_MAP: Array<[keyof typeof colorsV2, string]> = [
  // Dictionary — brand đỏ (primary) + xanh tìm kiếm (blue)
  ['primary100', '--dol2-primary-100'],
  ['blue10', '--dol2-blue-10'],
  ['blue20', '--dol2-blue-20'],
  ['blue100', '--dol2-blue-100'],
  ['blue120', '--dol2-blue-120'],
  ['lightGray60', '--dol2-light-gray-60'],
  ['lightGray80', '--dol2-light-gray-80'],
  ['black40', '--dol2-black-40'],
  ['black60', '--dol2-black-60'],
  ['black100', '--dol2-black-100'],

  // Grammar — brand tím (purple) + trạng thái đọc/làm (blue/green/yellow)
  ['purple5', '--dol2-purple-5'],
  ['purple10', '--dol2-purple-10'],
  ['purple100', '--dol2-purple-100'],
  ['gray10', '--dol2-gray-10'],
  ['gray20', '--dol2-gray-20'],
  ['gray100', '--dol2-gray-100'],
  ['gray120', '--dol2-gray-120'],
  ['gray160', '--dol2-gray-160'],
  ['gray180', '--dol2-gray-180'],
  ['green20', '--dol2-green-20'],
  ['green100', '--dol2-green-100'],
  ['yellow40', '--dol2-yellow-40'],
  ['yellow120', '--dol2-yellow-120'],

  // Chung 2 site
  ['white20', '--dol2-white-20'],
  ['white80', '--dol2-white-80'],
  ['white100', '--dol2-white-100'],
  ['neutral20', '--dol2-neutral-20'],
  ['neutral40', '--dol2-neutral-40'],
];

export const dolThemeV2CssVariables = `:root{${TOKEN_MAP.map(
  ([token, cssVar]) => `${cssVar}:${colorsV2[token]};`,
).join('')}}`;

export { colorsV2 };
