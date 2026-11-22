// pages/_app.tsx — port LandingBlogCommonLayout shell (Inter font-family, grid
// 1 cột, link không underline) + inject dol-theme tokens làm CSS variables
// (lib/theme.ts — giá trị đến từ @wakii/fe-shared/dol-theme).
import type { AppProps } from 'next/app';
import { dolThemeCssVariables } from '../lib/theme';
import '../styles/globals.css';

export default function LandingsApp({ Component, pageProps }: AppProps) {
  return (
    <>
      {/* dol-theme tokens — single source @wakii/fe-shared/dol-theme */}
      <style dangerouslySetInnerHTML={{ __html: dolThemeCssVariables }} />
      <Component {...pageProps} />
    </>
  );
}
