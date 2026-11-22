// lib/routing.ts — port logic router của doltech apps/landing-blog/pages/[...slug].tsx
// (getServerSideProps: strip /page/N → hỏi page-management theo url → PageTemplate
// switch theo urlInfo.type). Tách thuần để test không cần Next server.
//
// KHÁC BIỆT vs doltech (flag report): doltech hỏi CMS theo `/category{slug}` (basePath
// /category) và redirectUrls cũ 301 → canonical. content-svc corpus seed CHƯA có
// listing category pages (README TODO: endpoint all-url khi port nav) nên wakii giữ
// bảng LISTING_ROUTES tĩnh (type + category + SEO mặc định) — khi content-svc seed
// listing pages, fetchPage hit sẽ thắng bảng tĩnh (route tĩnh chỉ dùng khi page 404).
import { fetchBlogDetail, fetchBlogs, fetchPage } from './contentClient';
import type { BlogPage, ResolvedRoute, UrlInfo } from './models';

/** doltech PageTypeEnum subset cho blog landing listing (routers/route.ts). */
export const LISTING_PAGE_TYPES = [
  'LANDING_IELTS_REVIEW',
  'LANDING_READING_IELTS_BLOG',
  'LANDING_WRITING_IELTS_BLOG',
  'LANDING_SPEAKING_IELTS_BLOG',
  'LANDING_LISTENING_IELTS_BLOG',
  'LANDING_GRAMMAR_IELTS_BLOG',
  'LANDING_VOCAB_IELTS_BLOG',
  'LANDING_BOOK_REVIEW',
  'LANDING_IELTS_KNOWLEDGE',
] as const;

export type ListingPageType = (typeof LISTING_PAGE_TYPES)[number];

export interface ListingRoute {
  path: string;
  pageType: ListingPageType;
  /** content-svc `category` filter (doltech fetchPagedListBlog blogType). */
  category?: string;
  /** Default hero/SEO — chỉ dùng khi content-svc chưa có page cho path này. */
  title: string;
  description: string;
}

/**
 * Bảng route listing tĩnh — mirror danh mục SubHeaderLandingIelts của doltech
 * (libs/ui .../Landing/model/menus/menu-item/menu-item.ts). Paths là path nội
 * bộ wakii (doltech resolve URL động từ page-management).
 */
export const LISTING_ROUTES: ListingRoute[] = [
  {
    path: '/tong-quan-ielts',
    pageType: 'LANDING_IELTS_REVIEW',
    category: 'IELTS_INFO_BLOG',
    title: 'Tổng quan về IELTS',
    description: 'Tổng quan kỹ năng, định dạng đề thi và lộ trình luyện IELTS.',
  },
  {
    path: '/ielts-reading',
    pageType: 'LANDING_READING_IELTS_BLOG',
    category: 'READING_IELTS_BLOG',
    title: 'IELTS Reading',
    description: 'Kỹ thuật đọc hiểu IELTS theo trục ý tưởng Linear Thinking.',
  },
  {
    path: '/ielts-writing',
    pageType: 'LANDING_WRITING_IELTS_BLOG',
    category: 'WRITING_IELTS_BLOG',
    title: 'IELTS Writing',
    description: 'Cấu trúc bài viết Task 1 & Task 2 theo Linear Thinking.',
  },
  {
    path: '/ielts-speaking',
    pageType: 'LANDING_SPEAKING_IELTS_BLOG',
    category: 'SPEAKING_IELTS_BLOG',
    title: 'IELTS Speaking',
    description: 'Chiến thuật Speaking Part 1–3, trả lời tròn ý đủ điểm.',
  },
  {
    path: '/ielts-listening',
    pageType: 'LANDING_LISTENING_IELTS_BLOG',
    category: 'LISTENING_IELTS_BLOG',
    title: 'IELTS Listening',
    description: 'Luyện nghe theo section, bắt từ khoá và paraphrase.',
  },
  {
    path: '/ngu-phap-ielts',
    pageType: 'LANDING_GRAMMAR_IELTS_BLOG',
    category: 'GRAMMAR_IELTS_BLOG',
    title: 'Ngữ pháp IELTS',
    description: 'Ngữ pháp trọng tâm cho Writing & Speaking điểm cao.',
  },
  {
    path: '/tu-vung-ielts',
    pageType: 'LANDING_VOCAB_IELTS_BLOG',
    category: 'VOCAB_IELTS_BLOG',
    title: 'Từ vựng IELTS',
    description: 'Từ vựng học thuật theo chủ đề, dùng được ngay trong bài.',
  },
  {
    path: '/tai-lieu-ielts',
    pageType: 'LANDING_BOOK_REVIEW',
    category: 'BOOK_REVIEW_BLOG',
    title: 'Tài liệu IELTS',
    description: 'Review sách và tài liệu luyện IELTS đáng đọc.',
  },
  {
    path: '/kien-thuc-ielts',
    pageType: 'LANDING_IELTS_KNOWLEDGE',
    title: 'Kiến thức IELTS',
    description: 'Kiến thức IELTS tổng hợp — bài mới nhất từ Wakii.',
  },
];

export function findListingRoute(path: string): ListingRoute | undefined {
  return LISTING_ROUTES.find((r) => r.path === path);
}

export function isListingPageType(pageType?: string): pageType is ListingPageType {
  return (LISTING_PAGE_TYPES as readonly string[]).includes(pageType ?? '');
}

/** doltech pageUrlRegex — `/path/page/3` → page index 2. */
export function parsePagedPath(path: string): { path: string; pageIndex: number } {
  const match = /(^|\/)page\/(\d+)$/.exec(path);
  if (!match) return { path, pageIndex: 0 };
  return { path: path.slice(0, match.index), pageIndex: Number(match[2]) - 1 };
}

function urlInfoForListingRoute(route: ListingRoute): UrlInfo {
  return {
    canonical: route.path,
    seo: {
      dol: {
        title: route.title,
        description: route.description,
        subTitle: route.title,
      },
      social: { title: route.title, description: route.description },
    },
  };
}

/** Gộp source: chỉ 'live' khi mọi fetch đều live (fallback một phần = fixture). */
function mergeSource(...sources: Array<'live' | 'fixture'>): 'live' | 'fixture' {
  return sources.every((s) => s === 'live') ? 'live' : 'fixture';
}

export interface ResolveRouteResult extends ResolvedRoute {
  /** Listing payload khi kind='page' + isListingPageType(pageType). */
  blogPage?: BlogPage;
  /** Page index 0-based sau khi strip `/page/N`. */
  pageIndex: number;
}

/**
 * Port getServerSideProps resolution của doltech catch-all:
 * 1. strip `/page/N` suffix;
 * 2. hỏi page theo url — tìm thấy → render theo type (listing types lấy blog list);
 * 3. page 404 nhưng là route listing tĩnh → listing với SEO mặc định bảng tĩnh;
 * 4. còn lại → thử blog detail theo slug; không có → not-found.
 */
export async function resolveRoute(
  rawPath: string,
  opts: { locale?: string; region?: string } = {},
): Promise<ResolveRouteResult> {
  const { path: pagePath, pageIndex } = parsePagedPath(rawPath);

  const pageResult = await fetchPage(pagePath || '/', opts);
  if (pageResult.data) {
    const contentPage = pageResult.data;
    if (isListingPageType(contentPage.type)) {
      const listingRoute = findListingRoute(pagePath);
      const blogResult = await fetchBlogs({
        page: pageIndex,
        size: 10,
        category: listingRoute?.category,
      });
      return {
        kind: 'page',
        pageType: contentPage.type,
        urlInfo: contentPage.urlInfo,
        page: contentPage,
        blogPage: blogResult.data,
        pageIndex,
        source: mergeSource(pageResult.source, blogResult.source),
      };
    }
    return {
      kind: 'page',
      pageType: contentPage.type,
      urlInfo: contentPage.urlInfo,
      page: contentPage,
      pageIndex,
      source: pageResult.source,
    };
  }

  const listingRoute = findListingRoute(pagePath);
  if (listingRoute) {
    const blogResult = await fetchBlogs({ page: pageIndex, size: 10, category: listingRoute.category });
    return {
      kind: 'page',
      pageType: listingRoute.pageType,
      urlInfo: urlInfoForListingRoute(listingRoute),
      blogPage: blogResult.data,
      pageIndex,
      source: blogResult.source,
    };
  }

  const blogResult = await fetchBlogDetail(pagePath);
  if (blogResult.data) {
    return {
      kind: 'blog',
      pageType: 'VIEW_BLOG',
      urlInfo: blogResult.data.urlInfo,
      blog: blogResult.data,
      pageIndex,
      source: blogResult.source,
    };
  }

  return {
    kind: 'not-found',
    pageType: '',
    urlInfo: {},
    pageIndex,
    source: 'live',
  };
}
