// domain/types.ts — content model types (mirror contracts/openapi/content.yaml;
// generated client types sống ở src/types/api.d.ts — đây là domain view cho repo/
// service internals, giữ type-safety không kéo $ref chain vào db layer).
//
// Nguồn spec doltech (SMITH BE port):
//   - @types/ApiPageManagement.generated.d.ts — PageResponseDTOObject (url,
//     templateTypeId, pageStatus, extraInfo, redirectUrls, dol/thirdParty/google
//     SEO, pageSections, data), PageSectionDTO (link/type/linkSettings/
//     description/mediaInfo), GoogleSEOInfoDTO.schemaHtml, PageBlogDTO/BlogDTO.
//   - libs/ui/src/lib/figma/Layout/Landing/api/pages-landing.m2m.ts — fetcher
//     shapes (published page theo url; blog list paged; dictionary new/stats/
//     detail).
export type PageStatus = 'published' | 'unpublished' | 'editing';

export interface MediaInfo {
  url?: string;
  name?: string;
  alt?: string;
  caption?: string;
  type?: string;
}

export interface PageSection {
  id: string;
  type: string;
  ordering?: number;
  description?: string;
  link?: string;
  linkSettings?: ('OPEN_NEW_TAB' | 'NO_FOLLOW')[];
  mediaInfo?: MediaInfo[];
  [key: string]: unknown;
}

export interface SeoInfo {
  dol?: {
    title?: string;
    description?: string;
    image?: string;
    subTitle?: string;
    tocTitle?: string;
    author?: string;
    timeToRead?: string;
  };
  social?: { title?: string; description?: string; image?: string };
  google?: {
    noIndex?: boolean;
    noFollow?: boolean;
    schemas?: Record<string, unknown>[];
    schemaHtml?: string;
  };
}

export interface UrlInfo {
  metadata?: Record<string, unknown>;
  canonical?: string;
  redirectUrls?: string[];
  seo?: SeoInfo;
}

export interface PageRecord {
  id: string;
  slug: string; // url key — doltech PageResponseDTOObject.url ('/' cho home)
  type: string; // doltech templateTypeId (LANDING_HOME, VIEW_BLOG, ...)
  locale: string;
  region: string; // global | china (doltech +china/+global host variants)
  status: PageStatus;
  title: string;
  urlInfo: UrlInfo;
  sections: PageSection[];
  data?: Record<string, unknown>;
  publishedAt?: string | null;
  updatedAt?: string | null;
}

export interface BlogPostRecord {
  id: string;
  slug: string;
  title: string;
  category?: string; // doltech contentGroup (WRITING_IELTS_BLOG, ...)
  summary?: string;
  cover?: MediaInfo | null;
  author?: string;
  views: number;
  urlInfo: UrlInfo;
  body: PageSection[];
  status: PageStatus;
  locale: string;
  publishedAt?: string | null;
}

export interface DictionaryRelative {
  slug: string;
  word: string;
  viWord: string;
  pronunciation?: string;
}

/** Lite view cho new-words rail + typeahead results (doltech vi_word.raw shape). */
export interface DictionaryWordLite {
  slug: string;
  word: string;
  viWord: string;
  pronunciation?: string;
}

export interface DictionaryEntryRecord {
  id: string;
  slug: string;
  word: string;
  viWord: string;
  pronunciation?: string;
  definition?: string;
  examples: string[];
  relatives: DictionaryRelative[];
  stats: Record<string, unknown>;
  createdAt?: string | null;
  updatedAt?: string | null;
}
