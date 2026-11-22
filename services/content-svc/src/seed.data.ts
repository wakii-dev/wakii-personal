// seed.data.ts — corpus seed cho content-svc (DB mode boot-seed idempotent +
// mock mode cùng 1 nguồn — pattern exams-svc MOCK_FORMS/seedActiveForms).
//
// 3 sample pages đúng landing sections shape của doltech page-builder:
//   1. LANDING_HOME `/` (vi/global) — hero → features → testimonials → faq → cta
//   2. LANDING_HOME `/` (en/global) — locale variant (fallback chain có gì để rơi)
//   3. LANDING_DICTIONARY `/tra-tu-dien-anh-viet` (vi/global) — landing dictionary
// urlInfo mang đủ 3 nhánh SEO (dol/social/google.schemaHtml JSON-LD) như
// doltech PageResponseDTOObject; sections là PageSectionDTO composed blocks.
import type { BlogPostRecord, DictionaryEntryRecord, PageRecord } from './domain/types.js';

const UUID_PAGE_HOME_VI = 'c0a00000-0000-4000-8000-000000000001';
const UUID_PAGE_HOME_EN = 'c0a00000-0000-4000-8000-000000000002';
const UUID_PAGE_DICT = 'c0a00000-0000-4000-8000-000000000003';
const UUID_BLOG_1 = 'c0a00000-0000-4000-8000-000000000011';
const UUID_BLOG_2 = 'c0a00000-0000-4000-8000-000000000012';
const UUID_BLOG_3 = 'c0a00000-0000-4000-8000-000000000013';
const UUID_DICT = (n: number) => `c0a00000-0000-4000-8000-0000000001${String(n).padStart(2, '0')}`;

export const SEED_PAGES: PageRecord[] = [
  {
    id: UUID_PAGE_HOME_VI,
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
      { id: 'sec-faq', type: 'faq', ordering: 4, description: 'Câu hỏi thường gặp', items: [{ q: 'Linear Thinking là gì?', a: 'Phương pháp xử lý thông tin theo một trục ý tưởng duy nhất.' }] },
      { id: 'sec-cta', type: 'cta', ordering: 5, description: 'Bắt đầu ngay', link: '/dang-ky/hoc-thu', cta: { label: 'Đăng ký học thử', href: '/dang-ky/hoc-thu' } },
    ],
    data: { heroVariant: 'v2', showAppDownload: true },
    publishedAt: '2026-10-01T00:00:00.000Z',
    updatedAt: '2026-10-20T00:00:00.000Z',
  },
  {
    // Locale variant của home — English (fallback chain: hỏi en/global khi chỉ
    // có en hay chỉ có global vẫn tới được page này).
    id: UUID_PAGE_HOME_EN,
    slug: '/',
    type: 'LANDING_HOME',
    locale: 'en',
    region: 'global',
    status: 'published',
    title: 'Wakii — Linear Thinking English',
    urlInfo: {
      metadata: { subTitle: 'Linear Thinking for Vietnamese learners' },
      canonical: '/?locale=en',
      seo: {
        dol: {
          title: 'Wakii — Linear Thinking English',
          description: 'IELTS/TOEIC prep built on one line of thought.',
          image: 'https://cdn.wakii.local/landing/home-cover-en.jpg',
        },
        social: { title: 'Wakii — Linear Thinking English', description: 'One line of thought for reading, writing, speaking.' },
        google: { noIndex: false, schemas: [{ '@type': 'Organization', name: 'Wakii' }] },
      },
    },
    sections: [
      { id: 'sec-hero-en', type: 'hero', ordering: 1, headline: 'Master English with one line of thought', cta: { label: 'Free trial', href: '/signup/trial' } },
      { id: 'sec-features-en', type: 'features', ordering: 2, description: 'Linear Thinking pillars', items: [{ title: 'Read the line', description: 'Grasp the main idea in one pass' }] },
      { id: 'sec-cta-en', type: 'cta', ordering: 3, link: '/signup/trial', cta: { label: 'Start free', href: '/signup/trial' } },
    ],
    publishedAt: '2026-10-02T00:00:00.000Z',
    updatedAt: '2026-10-21T00:00:00.000Z',
  },
  {
    id: UUID_PAGE_DICT,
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
        dol: { title: 'Từ điển Anh–Việt Wakii', description: 'Tra từ Anh–Việt nhanh, có ví dụ + từ liên quan.', image: 'https://cdn.wakii.local/landing/dict-cover.jpg' },
        social: { title: 'Từ điển Anh–Việt Wakii', description: 'Tra từ Anh–Việt nhanh' },
        google: { noIndex: false, schemas: [{ '@type': 'WebSite', name: 'Wakii Dictionary', potentialAction: { '@type': 'SearchAction', target: '/api/content/v1/dictionary/search?q={q}', 'query-input': 'required name=q' } }] },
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
  },
];

export const SEED_BLOGS: BlogPostRecord[] = [
  {
    id: UUID_BLOG_1,
    slug: '/blog/ielts-writing-task-2-structure',
    title: 'Cấu trúc 4 đoạn cho IELTS Writing Task 2',
    category: 'WRITING_IELTS_BLOG',
    summary: 'Outline 3 bước theo Linear Thinking: quan điểm → trục ý → mở rộng.',
    cover: { url: 'https://cdn.wakii.local/blog/wt2-structure.jpg', type: 'image', alt: 'IELTS Writing Task 2' },
    author: 'Wakii Editor',
    views: 1520,
    urlInfo: {
      canonical: '/blog/ielts-writing-task-2-structure',
      seo: {
        dol: { title: 'Cấu trúc 4 đoạn cho IELTS Writing Task 2', description: 'Outline Linear Thinking cho Task 2.', timeToRead: '7 phút' },
        google: { noIndex: false, schemas: [{ '@type': 'BlogPosting', headline: 'Cấu trúc 4 đoạn cho IELTS Writing Task 2' }] },
      },
    },
    body: [
      { id: 'b1-intro', type: 'rich-text', ordering: 1, description: 'Task 2 không khó vì ý, mà vì ý RỜI. Bài này chốt 1 trục.' },
      { id: 'b1-h2-outline', type: 'rich-text', ordering: 2, description: 'Bước 1 — chốt quan điểm. Bước 2 — chọn trục. Bước 3 — mở rộng từng đoạn theo trục.' },
      { id: 'b1-sample', type: 'sample-answer', ordering: 3, description: 'Bài mẫu band 7.5 theo đúng 4 đoạn.', link: '/blog/ielts-writing-task-2-sample' },
      { id: 'b1-cta', type: 'cta', ordering: 4, link: '/dang-ky/hoc-thu', cta: { label: 'Luyện Writing cùng Wakii', href: '/dang-ky/hoc-thu' } },
    ],
    status: 'published',
    locale: 'vi',
    publishedAt: '2026-10-10T00:00:00.000Z',
  },
  {
    id: UUID_BLOG_2,
    slug: '/blog/toeic-part-7-linear-reading',
    title: 'Đọc Part 7 TOEIC theo trục ý tưởng',
    category: 'IELTS_INFO_BLOG',
    summary: 'Part 7 dài — đọc theo trục giúp bỏ qua bẫy chi tiết.',
    cover: { url: 'https://cdn.wakii.local/blog/toeic-p7.jpg', type: 'image', alt: 'TOEIC Part 7' },
    author: 'Wakii Editor',
    views: 980,
    urlInfo: {
      canonical: '/blog/toeic-part-7-linear-reading',
      seo: { dol: { title: 'Đọc Part 7 TOEIC theo trục ý tưởng', description: 'Kỹ thuật đọc Part 7 Linear Thinking.' } },
    },
    body: [
      { id: 'b2-intro', type: 'rich-text', ordering: 1, description: 'Part 7 đúng là chiến tranh thời gian.' },
      { id: 'b2-steps', type: 'rich-text', ordering: 2, description: '1. Đọc câu hỏi trước. 2. Tìm trục đoạn. 3. Loại đáp án lệch trục.' },
    ],
    status: 'published',
    locale: 'vi',
    publishedAt: '2026-10-14T00:00:00.000Z',
  },
  {
    id: UUID_BLOG_3,
    slug: '/blog/linear-thinking-la-gi',
    title: 'Linear Thinking là gì?',
    category: 'IELTS_INFO_BLOG',
    summary: 'Giới thiệu phương pháp xử lý thông tin theo một trục ý tưởng.',
    cover: { url: 'https://cdn.wakii.local/blog/linear-thinking.jpg', type: 'image', alt: 'Linear Thinking' },
    author: 'Wakii Founder',
    views: 3210,
    urlInfo: {
      canonical: '/blog/linear-thinking-la-gi',
      seo: { dol: { title: 'Linear Thinking là gì?', description: 'Cẩm nang phương pháp Wakii.' } },
    },
    body: [
      { id: 'b3-intro', type: 'rich-text', ordering: 1, description: 'Linear Thinking = xử lý mọi input ngôn ngữ theo MỘT trục ý tưởng.' },
      { id: 'b3-why', type: 'rich-text', ordering: 2, description: 'Não người Việt học tiếng Anh hay dịch từng từ — trục ý cắt ngang thói quen đó.' },
    ],
    status: 'published',
    locale: 'vi',
    publishedAt: '2026-10-18T00:00:00.000Z',
  },
];

export const SEED_DICTIONARY: DictionaryEntryRecord[] = [
  {
    id: UUID_DICT(1),
    slug: '/tu-dien/communication',
    word: 'communication',
    viWord: 'giao tiếp',
    pronunciation: '/kəˌmjuːnɪˈkeɪʃn/',
    definition: 'Sự trao đổi thông tin giữa người với người.',
    examples: ['Communication is the key to teamwork.', 'Verbal communication differs from written communication.'],
    relatives: [
      { slug: '/tu-dien/communicate', word: 'communicate', viWord: 'giao tiếp (động từ)', pronunciation: '/kəˈmjuːnɪkeɪt/' },
      { slug: '/tu-dien/community', word: 'community', viWord: 'cộng đồng', pronunciation: '/kəˈmjuːnəti/' },
      { slug: '/tu-dien/comprehension', word: 'comprehension', viWord: 'sự hiểu', pronunciation: '/ˌkɒmprɪˈhenʃn/' },
    ],
    stats: { views: 8421, searches: 1520 },
    createdAt: '2026-09-01T00:00:00.000Z',
    updatedAt: '2026-10-01T00:00:00.000Z',
  },
  {
    id: UUID_DICT(2),
    slug: '/tu-dien/environment',
    word: 'environment',
    viWord: 'môi trường',
    pronunciation: '/ɪnˈvaɪrənmənt/',
    definition: 'Toàn bộ điều kiện tự nhiên và xã hội bao quanh con người.',
    examples: ['We must protect the environment.', 'A supportive learning environment matters.'],
    relatives: [
      { slug: '/tu-dien/environmental', word: 'environmental', viWord: 'thuộc môi trường' },
      { slug: '/tu-dien/communication', word: 'communication', viWord: 'giao tiếp' },
    ],
    stats: { views: 12050, searches: 2100 },
    createdAt: '2026-09-02T00:00:00.000Z',
    updatedAt: '2026-10-02T00:00:00.000Z',
  },
  {
    id: UUID_DICT(3),
    slug: '/tu-dien/knowledge',
    word: 'knowledge',
    viWord: 'kiến thức',
    pronunciation: '/ˈnɒlɪdʒ/',
    definition: 'Hiểu biết có được qua học tập và kinh nghiệm.',
    examples: ['Knowledge is power.'],
    relatives: [{ slug: '/tu-dien/comprehension', word: 'comprehension', viWord: 'sự hiểu' }],
    stats: { views: 9900, searches: 1800 },
    createdAt: '2026-09-03T00:00:00.000Z',
    updatedAt: '2026-10-03T00:00:00.000Z',
  },
  {
    id: UUID_DICT(4),
    slug: '/tu-dien/comprehension',
    word: 'comprehension',
    viWord: 'sự hiểu',
    pronunciation: '/ˌkɒmprɪˈhenʃn/',
    definition: 'Khả năng hiểu nội dung đọc/nghe.',
    examples: ['Reading comprehension tests your ability to grasp main ideas.'],
    relatives: [{ slug: '/tu-dien/knowledge', word: 'knowledge', viWord: 'kiến thức' }],
    stats: { views: 6400, searches: 900 },
    createdAt: '2026-10-20T00:00:00.000Z',
    updatedAt: '2026-10-20T00:00:00.000Z',
  },
  {
    id: UUID_DICT(5),
    slug: '/tu-dien/community',
    word: 'community',
    viWord: 'cộng đồng',
    pronunciation: '/kəˈmjuːnəti/',
    definition: 'Nhóm người sống hoặc làm việc cùng nhau.',
    examples: ['The local community organized a clean-up day.'],
    relatives: [{ slug: '/tu-dien/communication', word: 'communication', viWord: 'giao tiếp' }],
    stats: { views: 5100, searches: 700 },
    createdAt: '2026-10-25T00:00:00.000Z',
    updatedAt: '2026-10-25T00:00:00.000Z',
  },
];
