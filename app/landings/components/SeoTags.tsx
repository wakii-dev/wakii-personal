// components/SeoTags.tsx — SEO head tags từ urlInfo (port buildSeoMeta +
// hardCodedSeoMetaData doltech). Render trực tiếp — React 19 tự hoist
// <title>/<meta>/<link> vào <head> (SSR + client), không cần next/head
// (side-effect của next/head chỉ chạy trong runtime Next — không test được).
import type { SeoMetaModel } from '../lib/seo';

export const OG_LOCALE = 'vi_VN';
export const TWITTER_SITE = '@EnglishDol';

export const SeoTags = ({ seo, ogImageAlt }: { seo: SeoMetaModel; ogImageAlt: string }) => {
  return (
    <>
      <title>{seo.title}</title>
      {seo.description && <meta name="description" content={seo.description} />}
      <link rel="canonical" href={seo.canonical} />
      <meta property="og:locale" content={OG_LOCALE} />
      <meta property="og:title" content={seo.ogTitle ?? seo.title} />
      {seo.ogDescription && <meta property="og:description" content={seo.ogDescription} />}
      {seo.ogImage && <meta property="og:image" content={seo.ogImage} />}
      {seo.ogImage && <meta property="og:image:type" content="image/jpeg" />}
      <meta property="og:image:alt" content={ogImageAlt} />
      <meta property="twitter:site" content={TWITTER_SITE} />
      {seo.robots && <meta name="robots" content={seo.robots} />}
    </>
  );
};
