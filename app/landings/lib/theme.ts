// lib/theme.ts — token bridge: giá trị design token đến từ
// @wakii/fe-shared/dol-theme (port 1:1 doltech design system — UI/UX parity
// mandate: dùng đúng giá trị này, KHÔNG tự chế). Inject 1 lần thành CSS custom
// properties trong pages/_app.tsx; styles/globals.css chỉ reference var(--dol-*).
import { colorsV2, font, radius } from '@wakii/fe-shared/dol-theme';

export const dolThemeCssVariables = `:root{
--dol-primary-100:${colorsV2.primary100};
--dol-primary-10:${colorsV2.primary10};
--dol-blue-80:${colorsV2.blue80};
--dol-black-100:${colorsV2.black100};
--dol-black-80:${colorsV2.black80};
--dol-white-100:${colorsV2.white100};
--dol-gray-10:${colorsV2.gray10};
--dol-gray-80:${colorsV2.gray80};
--dol-gray-100:${colorsV2.gray100};
--dol-neutral-20:${colorsV2.neutral20};
--dol-black-shadow-4:${colorsV2.blackShadow4};
--dol-radius-base:${radius.base}px;
--dol-radius-pill:${radius.pill}px;
--dol-font-family:${font.familyPrimary};
}`;

export { colorsV2, font, radius };
