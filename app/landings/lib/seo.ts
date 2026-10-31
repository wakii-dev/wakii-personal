// lib/seo.ts — port SEO head của doltech catch-all (SlugPage + buildSEOInfo +
// hardCodedSeoMetaData + useBuildSeoMeta essentials): title/description/canonical
// từ urlInfo (dol/social/google), JSON-LD google.schemaHtml inject verbatim,
// robots theo noIndex/noFollow, og:locale vi_VN + twitter:site như hardcode doltech.
import type { UrlInfo } from './models';

export const SITE_URL = (process.env.LANDING_SITE_URL?.trim() || 'http://localhost:3000').replace(/\/$/, '');

/** doltech replaceLandingBlogCanonicalUrl — canonical tuyệt đối trên domain này. */
export function toAbsoluteCanonical(urlInfo: UrlInfo, fallbackPath: string): string {
  const canonical = urlInfo.canonical || fallbackPath;
  if (/^https?:\/\//.test(canonical)) return canonical;
  return `${SITE_URL}${canonical.startsWith('/') ? '' : '/'}${canonical}`;
}

export interface SeoMetaModel {
  title: string;
  description?: string;
  canonical: string;
  ogTitle?: string;
  ogDescription?: string;
  ogImage?: string;
  robots?: string;
  /** Raw JSON-LD script html (doltech google.schemaHtml) — inject verbatim. */
  schemaHtml?: string;
}

export function buildSeoMeta(urlInfo: UrlInfo, fallbackTitle: string, fallbackPath: string): SeoMetaModel {
  const dol = urlInfo.seo?.dol ?? {};
  const social = urlInfo.seo?.social ?? {};
  const google = urlInfo.seo?.google ?? {};

  const robotsParts: string[] = [];
  if (google.noIndex) robotsParts.push('noindex');
  if (google.noFollow) robotsParts.push('nofollow');

  return {
    title: dol.title || social.title || fallbackTitle,
    description: dol.description || social.description,
    canonical: toAbsoluteCanonical(urlInfo, fallbackPath),
    ogTitle: social.title || dol.title,
    ogDescription: social.description || dol.description,
    ogImage: social.image || dol.image,
    robots: robotsParts.length > 0 ? robotsParts.join(',') : undefined,
    schemaHtml: google.schemaHtml,
  };
}

/** Metadata bag bổ sung từ urlInfo.metadata (subTitle/tocTitle/timeToRead). */
export function readMetadata(urlInfo: UrlInfo): Record<string, unknown> {
  return urlInfo.metadata ?? {};
}
