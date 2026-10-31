// lib/contentClient.ts — client content-svc cho landing SSR (HOI-13).
//
// Endpoints (contracts/openapi/content.yaml, service LIVE :8084):
//   GET /v1/pages/{slug}?locale=&region=   — published page theo url key
//   GET /v1/blogs?page=&size=&category=    — list paged (envelope PageBlogDTO)
//   GET /v1/blogs/{slug}                   — blog detail (body sections + urlInfo)
// SSR m2m profile như doltech pages-landing.m2m.ts (Bearer JWT server-side).
//
// FALLBACK DAY-1 (pattern app/shell/src/api/lms.ts): fetch FAIL (service chưa
// dậy/mạng/5xx/401) → FIXTURE identical-shape (lib/fixtures.ts copy seed
// content-svc). 404 từ service ĐANG SỐNG = thật sự không có → KHÔNG fallback
// (router trả not-found). `source` ('live'|'fixture') cho devtools + test.
import {
  FIXTURE_BLOGS,
  FIXTURE_BLOG_LIST,
  FIXTURE_PAGES,
} from './fixtures';
import type {
  BlogDetail,
  BlogPage,
  ContentPage,
  Fetched,
} from './models';

// ─── Base URL ────────────────────────────────────────────────────────────────
// Service mount đúng prefix gateway (conventions/08 — servers.url /api/content):
// đã verify LIVE: GET http://localhost:8084/api/content/v1/blogs trả envelope.
const DEFAULT_BASE_URL = 'http://localhost:8084/api/content';

export const CONTENT_BASE_URL = process.env.CONTENT_SVC_URL?.trim() || DEFAULT_BASE_URL;
/** m2m token (issuer auth-mock/wakii-auth — content-svc tự verify HS256). */
const CONTENT_TOKEN = process.env.CONTENT_SVC_TOKEN?.trim() || '';
const DEFAULT_LOCALE = process.env.CONTENT_DEFAULT_LOCALE?.trim() || 'vi';
const DEFAULT_REGION = process.env.CONTENT_DEFAULT_REGION?.trim() || 'global';
const FETCH_TIMEOUT_MS = 5_000;

export interface ListBlogsParams {
  page?: number;
  size?: number;
  /** doltech contentGroup filter (fetchPagedListBlog blogType) —vd WRITING_IELTS_BLOG. */
  category?: string;
}

class ContentFetchError extends Error {
  constructor(
    message: string,
    /** 'network' = không tới được service (→ fixture); 'http' có status. */
    readonly kind: 'network' | 'http',
    readonly status?: number,
  ) {
    super(message);
  }
}

async function contentFetch(path: string): Promise<unknown> {
  const url = `${CONTENT_BASE_URL}${path}`;
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (CONTENT_TOKEN) headers.Authorization = `Bearer ${CONTENT_TOKEN}`;

  let res: Response;
  try {
    res = await fetch(url, { headers, signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
  } catch (cause) {
    throw new ContentFetchError(`content-svc unreachable: ${url} (${String(cause)})`, 'network');
  }
  if (res.status === 404) {
    throw new ContentFetchError(`content-svc 404: ${path}`, 'http', 404);
  }
  if (!res.ok) {
    throw new ContentFetchError(`content-svc ${res.status}: ${path}`, 'http', res.status);
  }
  return res.json();
}

/** GET /v1/pages/{slug} — data=null khi (service sống && 404) hoặc fixture không có slug. */
export async function fetchPage(
  slug: string,
  opts: { locale?: string; region?: string } = {},
): Promise<Fetched<ContentPage | null>> {
  const query = new URLSearchParams({
    locale: opts.locale ?? DEFAULT_LOCALE,
    region: opts.region ?? DEFAULT_REGION,
  });
  try {
    const page = (await contentFetch(
      `/v1/pages/${encodeURIComponent(slug)}?${query.toString()}`,
    )) as ContentPage;
    return { data: page, source: 'live' };
  } catch (ex) {
    if (ex instanceof ContentFetchError && ex.kind === 'http' && ex.status === 404) {
      // Service trả lời và khẳng định không có — thử fixture chỉ khi fixture có
      // (slug ngoài corpus vẫn là not-found thật).
      const fixture = FIXTURE_PAGES.find((p) => p.slug === slug) ?? null;
      return { data: fixture, source: fixture ? 'fixture' : 'live' };
    }
    console.warn(`[landings] fetchPage fallback fixture (${String(ex)})`);
    return {
      data: FIXTURE_PAGES.find((p) => p.slug === slug) ?? null,
      source: 'fixture',
    };
  }
}

/** GET /v1/blogs — paged list (envelope PageBlogDTO). */
export async function fetchBlogs(params: ListBlogsParams = {}): Promise<Fetched<BlogPage>> {
  const page = params.page ?? 0;
  const size = params.size ?? 10;
  const query = new URLSearchParams({
    page: String(page),
    size: String(size),
  });
  if (params.category) query.set('category', params.category);
  try {
    const blogPage = (await contentFetch(`/v1/blogs?${query.toString()}`)) as BlogPage;
    return { data: blogPage, source: 'live' };
  } catch (ex) {
    console.warn(`[landings] fetchBlogs fallback fixture (${String(ex)})`);
    const items = params.category
      ? FIXTURE_BLOG_LIST.filter((b) => b.category === params.category)
      : FIXTURE_BLOG_LIST;
    return {
      data: {
        content: items.slice(page * size, page * size + size),
        totalElements: items.length,
        totalPages: Math.max(1, Math.ceil(items.length / size)),
        number: page,
        size,
      },
      source: 'fixture',
    };
  }
}

/** GET /v1/blogs/{slug} — detail; data=null khi không tồn tại (live 404 + fixture miss). */
export async function fetchBlogDetail(slug: string): Promise<Fetched<BlogDetail | null>> {
  try {
    const blog = (await contentFetch(`/v1/blogs/${encodeURIComponent(slug)}`)) as BlogDetail;
    return { data: blog, source: 'live' };
  } catch (ex) {
    if (ex instanceof ContentFetchError && ex.kind === 'http' && ex.status === 404) {
      const fixture = FIXTURE_BLOGS.find((b) => b.slug === slug) ?? null;
      return { data: fixture, source: fixture ? 'fixture' : 'live' };
    }
    console.warn(`[landings] fetchBlogDetail fallback fixture (${String(ex)})`);
    return {
      data: FIXTURE_BLOGS.find((b) => b.slug === slug) ?? null,
      source: 'fixture',
    };
  }
}

// ─── Test hooks (vi.stubGlobal-friendly) ─────────────────────────────────────

export const __internals = { contentFetch, CONTENT_BASE_URL };
