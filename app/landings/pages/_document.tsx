// pages/_document.tsx — html lang vi (landing doltech tiếng Việt).
import { Head, Html, Main, NextScript } from 'next/document';
import type { DocumentProps } from 'next/document';

export default function Document(_props: DocumentProps) {
  return (
    <Html lang="vi">
      <Head />
      <body>
        <Main />
        <NextScript />
      </body>
    </Html>
  );
}
