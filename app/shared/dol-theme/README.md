# @wakii/dol-theme — doltech design tokens (UI/UX parity)

> MANDATE: "UI/UX phải giống như doltech". Every wakii FE surface ports doltech's visual
> language. This package is the single source of those values — do NOT hardcode colors
> in components; import from here. Do NOT invent new values.

## Contents (ported 1:1 from doltech `libs/ui/src/lib/figma/`)
- `colors-v2.ts` — verbatim 783-line `colorsV2` (primary `#D42525` scale + alpha, neutrals,
  semantic yellow/green/red, blue/navyBlue/waveBlue AI gradients, blackShadow ramp).
- `shadows.ts` — verbatim `shadows` (zIndex1–5 layered, top/right variants, inset borders,
  neutralBlue ramps).
- `tokens.ts` — radius (8 base / 12 buttonV1 / 15 pill), font families (Inter primary),
  breakpoints (768/1366/1920) + device ranges, LMS shell geometry (64px topbar, 264px sidebar,
  gray10 body, 1016px exam content), typography variant system `"Bold/16px | 24px"` with
  `parseTypographyVariant()`.

## Usage
```ts
import { colorsV2, shadows, radius, shellGeometry, typography } from '@wakii/fe-shared/dol-theme';

const ExamCanvas = styled.div`
  background: ${colorsV2.gray10};
  max-width: ${shellGeometry.examContentMaxWidth}px;
  border-radius: ${radius.base}px;
  box-shadow: ${shadows.zIndex2};
`;
```

## Parity key
Brand red `#D42525` · 8px radius · Inter · 64px topbar + 264px sider LMS shell ·
exam canvas gray10 / 1016px · variant typography · layered shadows · no dark mode.
