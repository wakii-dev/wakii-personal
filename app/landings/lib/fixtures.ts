// lib/fixtures.ts — FALLBACK DAY-1 (nhiệm vụ WEAVER, pattern app/shell/src/api/lms.ts:
// fetch fail → FIXTURE, UI render GIỐNG HỆT từ 2 nguồn — một shape duy nhất + cờ source).
// Giá trị copy từ services/content-svc/src/seed.data.ts (SEED_PAGES/SEED_BLOGS) —
// ĐỪNG sửa một bên: fixture phải luôn identical shape + giá trị với corpus seed
// content-svc để test/visual không phân biệt live vs fixture.
import type { BlogDetail, BlogListItem, ContentPage } from './models';

export const FIXTURE_PAGE_HOME: ContentPage = {
  id: 'c0a00000-0000-4000-8000-000000000001',
  slug: '/',
  type: 'LANDING_HOME',
  locale: 'vi',
  region: 'global',
  status: 'published',
  title: 'Wakii — Học tiếng Anh tuyến tính',
  urlInfo: {
    metadata: { subTitle: 'Linear Thinking cho người Việt', tocTitle: 'Mục lục', timeToRead: '3 phút' },
    canonical: '/',
    redirectUrls: ['/home', '/trang-chu'],
    seo: {
      dol: {
        title: 'Wakii — Học tiếng Anh tuyến tính',
        description: 'Nền tảng luyện thi IELTS/TOEIC với phương pháp Linear Thinking.',
        image: 'https://cdn.wakii.local/landing/home-cover-vi.jpg',
        author: 'Wakii Editor',
      },
      social: {
        title: 'Wakii — Học tiếng Anh tuyến tính',
        description: 'Linear Thinking: đọc hiểu — viết — nói theo một trục ý tưởng.',
        image: 'https://cdn.wakii.local/landing/home-cover-vi.jpg',
      },
      google: {
        noIndex: false,
        noFollow: false,
        schemas: [{ '@type': 'Organization', name: 'Wakii', url: 'https://wakii.local' }],
        schemaHtml:
          '<script type="application/ld+json">{"@context":"https://schema.org","@type":"Organization","name":"Wakii"}</script>',
      },
    },
  },
  sections: [
    {
      id: 'sec-hero',
      type: 'hero',
      ordering: 1,
      description: 'Master English with one line of thought.',
      link: '/dang-ky/hoc-thu',
      linkSettings: ['OPEN_NEW_TAB'],
      mediaInfo: [
        { url: 'https://cdn.wakii.local/landing/hero-vi.mp4', type: 'video', name: 'hero-vi', alt: 'Wakii hero' },
      ],
      headline: 'Học tiếng Anh tuyến tính',
      subHeadline: 'Một trục ý tưởng cho đọc — viết — nói',
      cta: { label: 'Học thử miễn phí', href: '/dang-ky/hoc-thu' },
    },
    {
      id: 'sec-features',
      type: 'features',
      ordering: 2,
      description: '6 trụ cột Linear Thinking',
      items: [
        { title: 'Đọc theo trục', description: 'Nắm ý chính trong 1 lượt đọc' },
        { title: 'Viết theo trục', description: 'Outline 3 bước, không lạc ý' },
        { title: 'Nói theo trục', description: 'Trả lời tròn ý, đủ điểm' },
      ],
    },
    {
      id: 'sec-testimonials',
      type: 'testimonials',
      ordering: 3,
      description: 'Học viên nói gì',
      items: [
        { name: 'Lan (8.0 IELTS)', quote: 'Reading từ 6.0 lên 8.0 sau 2 tháng.' },
        { name: 'Minh (TOEIC 905)', quote: 'Áp trục ý tưởng vào Part 7 nhanh hơn hẳn.' },
      ],
    },
    {
      id: 'sec-faq',
      type: 'faq',
      ordering: 4,
      description: 'Câu hỏi thường gặp',
      items: [{ q: 'Linear Thinking là gì?', a: 'Phương pháp xử lý thông tin theo một trục ý tưởng duy nhất.' }],
    },
    {
      id: 'sec-cta',
      type: 'cta',
      ordering: 5,
      description: 'Bắt đầu ngay',
      link: '/dang-ky/hoc-thu',
      cta: { label: 'Đăng ký học thử', href: '/dang-ky/hoc-thu' },
    },
  ],
  data: { heroVariant: 'v2', showAppDownload: true },
  publishedAt: '2026-10-01T00:00:00.000Z',
  updatedAt: '2026-10-20T00:00:00.000Z',
};

export const FIXTURE_PAGE_DICTIONARY: ContentPage = {
  id: 'c0a00000-0000-4000-8000-000000000003',
  slug: '/tra-tu-dien-anh-viet',
  type: 'LANDING_DICTIONARY',
  locale: 'vi',
  region: 'global',
  status: 'published',
  title: 'Từ điển Anh–Việt Wakii',
  urlInfo: {
    metadata: { subTitle: 'EV Dictionary' },
    canonical: '/tra-tu-dien-anh-viet',
    seo: {
      dol: {
        title: 'Từ điển Anh–Việt Wakii',
        description: 'Tra từ Anh–Việt nhanh, có ví dụ + từ liên quan.',
        image: 'https://cdn.wakii.local/landing/dict-cover.jpg',
      },
      social: { title: 'Từ điển Anh–Việt Wakii', description: 'Tra từ Anh–Việt nhanh' },
      google: { noIndex: false },
    },
  },
  sections: [
    { id: 'sec-dict-hero', type: 'hero', ordering: 1, headline: 'Tra từ Anh–Việt trong 1 giây', cta: { label: 'Tra ngay', href: '#search' } },
    { id: 'sec-dict-new', type: 'dictionary-new-words', ordering: 2, description: 'Từ mới hôm nay', size: 6 },
    { id: 'sec-dict-stats', type: 'dictionary-stats', ordering: 3, description: 'Thống kê từ điển' },
  ],
  data: { newWordsSize: 6, suggestionSize: 5 },
  publishedAt: '2026-10-05T00:00:00.000Z',
  updatedAt: '2026-10-25T00:00:00.000Z',
};

export const FIXTURE_PAGES: ContentPage[] = [FIXTURE_PAGE_HOME, FIXTURE_PAGE_DICTIONARY];

export const FIXTURE_BLOG_1: BlogDetail = {
  slug: '/blog/ielts-writing-task-2-structure',
  title: 'Cấu trúc 4 đoạn cho IELTS Writing Task 2',
  category: 'WRITING_IELTS_BLOG',
  summary: 'Outline 3 bước theo Linear Thinking: quan điểm → trục ý → mở rộng.',
  cover: { url: 'https://cdn.wakii.local/blog/wt2-structure.jpg', type: 'image', alt: 'IELTS Writing Task 2' },
  author: 'Wakii Editor',
  views: 1520,
  publishedAt: '2026-10-10T00:00:00.000Z',
  urlInfo: {
    canonical: '/blog/ielts-writing-task-2-structure',
    seo: {
      dol: {
        title: 'Cấu trúc 4 đoạn cho IELTS Writing Task 2',
        description: 'Outline Linear Thinking cho Task 2.',
        timeToRead: '7 phút',
      },
      google: { noIndex: false, schemas: [{ '@type': 'BlogPosting', headline: 'Cấu trúc 4 đoạn cho IELTS Writing Task 2' }] },
    },
  },
  body: [
    { id: 'b1-intro', type: 'rich-text', ordering: 1, description: 'Task 2 không khó vì ý, mà vì ý RỜI. Bài này chốt 1 trục.' },
    { id: 'b1-h2-outline', type: 'rich-text', ordering: 2, description: 'Bước 1 — chốt quan điểm. Bước 2 — chọn trục. Bước 3 — mở rộng từng đoạn theo trục.' },
    { id: 'b1-sample', type: 'sample-answer', ordering: 3, description: 'Bài mẫu band 7.5 theo đúng 4 đoạn.', link: '/blog/ielts-writing-task-2-sample' },
    { id: 'b1-cta', type: 'cta', ordering: 4, link: '/dang-ky/hoc-thu', cta: { label: 'Luyện Writing cùng Wakii', href: '/dang-ky/hoc-thu' } },
  ],
};

export const FIXTURE_BLOG_2: BlogDetail = {
  slug: '/blog/toeic-part-7-linear-reading',
  title: 'Đọc Part 7 TOEIC theo trục ý tưởng',
  category: 'IELTS_INFO_BLOG',
  summary: 'Part 7 dài — đọc theo trục giúp bỏ qua bẫy chi tiết.',
  cover: { url: 'https://cdn.wakii.local/blog/toeic-p7.jpg', type: 'image', alt: 'TOEIC Part 7' },
  author: 'Wakii Editor',
  views: 980,
  publishedAt: '2026-10-14T00:00:00.000Z',
  urlInfo: {
    canonical: '/blog/toeic-part-7-linear-reading',
    seo: { dol: { title: 'Đọc Part 7 TOEIC theo trục ý tưởng', description: 'Kỹ thuật đọc Part 7 Linear Thinking.' } },
  },
  body: [
    { id: 'b2-intro', type: 'rich-text', ordering: 1, description: 'Part 7 đúng là chiến tranh thời gian.' },
    { id: 'b2-steps', type: 'rich-text', ordering: 2, description: '1. Đọc câu hỏi trước. 2. Tìm trục đoạn. 3. Loại đáp án lệch trục.' },
  ],
};

export const FIXTURE_BLOG_3: BlogDetail = {
  slug: '/blog/linear-thinking-la-gi',
  title: 'Linear Thinking là gì?',
  category: 'IELTS_INFO_BLOG',
  summary: 'Giới thiệu phương pháp xử lý thông tin theo một trục ý tưởng.',
  cover: { url: 'https://cdn.wakii.local/blog/linear-thinking.jpg', type: 'image', alt: 'Linear Thinking' },
  author: 'Wakii Founder',
  views: 3210,
  publishedAt: '2026-10-18T00:00:00.000Z',
  urlInfo: {
    canonical: '/blog/linear-thinking-la-gi',
    seo: { dol: { title: 'Linear Thinking là gì?', description: 'Cẩm nang phương pháp Wakii.' } },
  },
  body: [
    { id: 'b3-intro', type: 'rich-text', ordering: 1, description: 'Linear Thinking = xử lý mọi input ngôn ngữ theo MỘT trục ý tưởng.' },
    { id: 'b3-why', type: 'rich-text', ordering: 2, description: 'Não người Việt học tiếng Anh hay dịch từng từ — trục ý cắt ngang thói quen đó.' },
  ],
};

export const FIXTURE_BLOGS: BlogDetail[] = [FIXTURE_BLOG_1, FIXTURE_BLOG_2, FIXTURE_BLOG_3];

/** List items cắt từ FIXTURE_BLOGS — đúng cách toListItem của content-svc. */
export const FIXTURE_BLOG_LIST: BlogListItem[] = FIXTURE_BLOGS.map((b) => ({
  slug: b.slug,
  title: b.title,
  category: b.category ?? null,
  summary: b.summary ?? null,
  cover: b.cover ?? null,
  author: b.author ?? null,
  views: b.views,
  publishedAt: b.publishedAt ?? null,
}));
