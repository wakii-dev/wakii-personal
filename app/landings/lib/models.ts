// lib/models.ts — TS mirror của contracts/openapi/content.yaml (components.schemas).
// Shape giữ 1:1 với doltech PageResponseDTOObject/PageSectionDTO/BlogDTO —
// responses thật của content-svc (services/content-svc/src/routes/{pages,blogs}.ts)
// marshal đúng các field này, fixture (lib/fixtures.ts) copy từ seed.data.ts.
// KHÔNG thêm/bỏ field — contract-first.

/** MediaInfoDTO — một media asset trong section block (content.yaml MediaInfo). */
export interface MediaInfo {
  url?: string;
  name?: string;
  alt?: string;
  caption?: string;
  type?: string;
}

/** PageSectionDTO — một composed page-builder block (content.yaml PageSection). */
export interface PageSection {
  id: string;
  /** Block discriminator: hero | features | testimonials | cta | faq | rich-text | sample-answer | ... */
  type: string;
  ordering?: number;
  description?: string;
  link?: string;
  linkSettings?: Array<'OPEN_NEW_TAB' | 'NO_FOLLOW'>;
  mediaInfo?: MediaInfo[];
  /** Block payload tự do theo template (additionalProperties trong contract). */
  [key: string]: unknown;
}

/** DolSEOInfoDTO — first-party SEO + reading meta. */
export interface SeoDolInfo {
  title?: string;
  description?: string;
  image?: string;
  subTitle?: string;
  tocTitle?: string;
  author?: string;
  timeToRead?: string;
}

/** SocialSEOInfoDTO — OpenGraph/Twitter card. */
export interface SeoSocialInfo {
  title?: string;
  description?: string;
  image?: string;
}

/** GoogleSEOInfoDTO — crawler directives + schema.org payloads. */
export interface SeoGoogleInfo {
  noIndex?: boolean;
  noFollow?: boolean;
  schemas?: Array<Record<string, unknown>>;
  /** Raw JSON-LD script-tag html inject verbatim vào <head> (doltech google.schemaHtml). */
  schemaHtml?: string;
}

export interface SeoInfo {
  dol?: SeoDolInfo;
  social?: SeoSocialInfo;
  google?: SeoGoogleInfo;
}

/** PageResponseDTOObject — url-level metadata bundle gắn với mọi page. */
export interface UrlInfo {
  metadata?: Record<string, unknown>;
  canonical?: string;
  redirectUrls?: string[];
  seo?: SeoInfo;
}

/** GET /v1/pages/{slug} — published page, composed view (content.yaml Page). */
export interface ContentPage {
  id: string;
  slug: string;
  /** doltech templateTypeId/PageTypeEnum — free string (LANDING_HOME, ...). */
  type: string;
  locale: string;
  region: string;
  status: 'published';
  title: string;
  urlInfo: UrlInfo;
  sections: PageSection[];
  data?: Record<string, unknown>;
  publishedAt: string | null;
  updatedAt: string | null;
}

/** GET /v1/blogs — item trong envelope (content.yaml BlogListItem). */
export interface BlogListItem {
  slug: string;
  title: string;
  /** doltech contentGroup, e.g. WRITING_IELTS_BLOG / IELTS_INFO_BLOG. */
  category?: string | null;
  summary?: string | null;
  cover?: MediaInfo | null;
  author?: string | null;
  views?: number;
  publishedAt: string | null;
}

/** GET /v1/blogs/{slug} — detail: list item + body sections + urlInfo SEO. */
export interface BlogDetail extends BlogListItem {
  urlInfo: UrlInfo;
  body: PageSection[];
}

/** GET /v1/blogs — envelope mirror Spring PageBlogDTO (content.yaml BlogPage). */
export interface BlogPage {
  content: BlogListItem[];
  totalElements: number;
  totalPages: number;
  number: number;
  size: number;
}

/** Nguồn dữ liệu — 'live' content-svc trả OK, 'fixture' khi fetch fail (day-1). */
export type ContentSource = 'live' | 'fixture';

export interface Fetched<T> {
  data: T;
  source: ContentSource;
}

/** Kết quả resolve 1 route: page | blog detail | 404 (doltech SlugPageProps shape). */
export interface ResolvedRoute {
  kind: 'page' | 'blog' | 'not-found';
  urlInfo: UrlInfo;
  pageType: string;
  /** Chỉ set khi kind='page'. */
  page?: ContentPage;
  /** Chỉ set khi kind='blog'. */
  blog?: BlogDetail;
  source: ContentSource;
}
