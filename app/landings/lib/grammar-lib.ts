// lib/grammar-lib.ts — data + helpers cho landing grammar (port 1:1 doltech
// apps/landing-grammar + libs/domains/landing-grammar + libs/domains/grammar
// constants). Data NGÀY 1 là MOCK CỤC BỘ với shape mirror API doltech
// (theoryList/exerciseList envelope {data:{content,totalPages,...}}, topicList,
// elastic search results). Khi có service grammar thật, thay phần lookup — UI giữ.
import type { UrlInfo } from './models';

// ─── Template types (doltech GrammarTemplateTypeEnum) ────────────────────────

export const GrammarTemplateTypeEnum = {
  LANDING_HOME: 'LANDING_HOME',
  LANDING_GRAMMAR_THEORY: 'LANDING_GRAMMAR_THEORY',
  LANDING_GRAMMAR_EXERCISE: 'LANDING_GRAMMAR_EXERCISE',
  BLOG_GRAMMAR_THEORY: 'BLOG_GRAMMAR_THEORY',
  BLOG_GRAMMAR_EXERCISE: 'BLOG_GRAMMAR_EXERCISE',
} as const;

export type GrammarTemplateType =
  (typeof GrammarTemplateTypeEnum)[keyof typeof GrammarTemplateTypeEnum];

/** doltech ReadDoStatusEnum — trạng thái đọc/làm của user (auth). */
export const ReadDoStatusEnum = {
  NOT_STARTED: 'NOT_STARTED',
  IN_PROGRESS: 'IN_PROGRESS',
  COMPLETED: 'COMPLETED',
} as const;

export type ReadDoStatus = (typeof ReadDoStatusEnum)[keyof typeof ReadDoStatusEnum];

// ─── Topics (1:1 libs/domains/grammar/lib/shared/utils/constants.tsx) ────────

export const GrammarTopicTypeEnum = {
  CAC_THI_TRONG_TIENG_ANH: 'TENSES',
  DANH_TU: 'NOUN',
  DAI_TU: 'PRONOUN',
  DONG_TU: 'VERB',
  TRANG_TU: 'ADVERB',
  TINH_TU: 'ADJECTIVE',
  LIEN_TU: 'CONJUNCTION',
  GIOI_TU: 'PREPOSITION',
  THAN_TU: 'INTERJECTION',
  MAO_TU: 'ARTICLE',
  CAU_TRUC_CAU: 'SENTENCE',
  MENH_DE: 'CLAUSE',
  TU_HAN_DINH: 'DETERMINER',
  OTHER: 'OTHER',
} as const;

export type GrammarTopicId = (typeof GrammarTopicTypeEnum)[keyof typeof GrammarTopicTypeEnum];

/** GrammarTopicTypeContent — topicId → tên hiển thị (1:1 doltech). */
export const GrammarTopicTypeContent: Record<GrammarTopicId, string> = {
  [GrammarTopicTypeEnum.CAC_THI_TRONG_TIENG_ANH]: 'Thì trong tiếng Anh',
  [GrammarTopicTypeEnum.DANH_TU]: 'Danh từ',
  [GrammarTopicTypeEnum.DAI_TU]: 'Đại từ',
  [GrammarTopicTypeEnum.DONG_TU]: 'Động từ',
  [GrammarTopicTypeEnum.TRANG_TU]: 'Trạng từ',
  [GrammarTopicTypeEnum.TINH_TU]: 'Tính từ',
  [GrammarTopicTypeEnum.LIEN_TU]: 'Liên từ',
  [GrammarTopicTypeEnum.GIOI_TU]: 'Giới từ',
  [GrammarTopicTypeEnum.THAN_TU]: 'Thán từ',
  [GrammarTopicTypeEnum.MAO_TU]: 'Mạo từ',
  [GrammarTopicTypeEnum.CAU_TRUC_CAU]: 'Cấu trúc câu',
  [GrammarTopicTypeEnum.MENH_DE]: 'Mệnh đề',
  [GrammarTopicTypeEnum.TU_HAN_DINH]: 'Từ hạn định',
  [GrammarTopicTypeEnum.OTHER]: 'Điểm ngữ pháp khác',
};

/** GrammarUrlByTopicType — topicId → url segment (1:1 doltech). */
export const GrammarUrlByTopicType: Record<GrammarTopicId, string> = {
  [GrammarTopicTypeEnum.CAC_THI_TRONG_TIENG_ANH]: 'thi-trong-tieng-anh',
  [GrammarTopicTypeEnum.DANH_TU]: 'danh-tu',
  [GrammarTopicTypeEnum.DAI_TU]: 'dai-tu',
  [GrammarTopicTypeEnum.DONG_TU]: 'dong-tu',
  [GrammarTopicTypeEnum.TRANG_TU]: 'trang-tu',
  [GrammarTopicTypeEnum.TINH_TU]: 'tinh-tu',
  [GrammarTopicTypeEnum.LIEN_TU]: 'lien-tu',
  [GrammarTopicTypeEnum.GIOI_TU]: 'gioi-tu',
  [GrammarTopicTypeEnum.THAN_TU]: 'than-tu',
  [GrammarTopicTypeEnum.MAO_TU]: 'mao-tu',
  [GrammarTopicTypeEnum.CAU_TRUC_CAU]: 'cau-truc-cau',
  [GrammarTopicTypeEnum.MENH_DE]: 'menh-de',
  [GrammarTopicTypeEnum.TU_HAN_DINH]: 'tu-han-dinh',
  [GrammarTopicTypeEnum.OTHER]: 'diem-ngu-phap-khac',
};

/** GrammarTopicTypeByUrl — url segment → topicId (1:1 doltech). */
export const GrammarTopicTypeByUrl: Record<string, GrammarTopicId> = Object.fromEntries(
  Object.entries(GrammarUrlByTopicType).map(([topicId, urlSegment]) => [
    urlSegment,
    topicId as GrammarTopicId,
  ]),
);

// ─── Routes nội bộ (doltech landingRoutingUrls + CMS url) ────────────────────

export const GRAMMAR_THEORY_PATH = '/grammar/ly-thuyet';
export const GRAMMAR_EXERCISE_PATH = '/grammar/bai-tap';
export const GRAMMAR_SEARCH_RESULT_PATH = '/grammar/tim-kiem';
export const GRAMMAR_DETAIL_BASE = '/grammar/bai';

/** getExerciseOrTheoryByTopicId — listing url kèm ?topic=segment. */
export function lessonListUrl(
  type: 'theory' | 'exercise',
  topicId?: GrammarTopicId,
): string {
  const base = type === 'theory' ? GRAMMAR_THEORY_PATH : GRAMMAR_EXERCISE_PATH;
  if (!topicId) return base;
  const segment = GrammarUrlByTopicType[topicId];
  return segment ? `${base}?topic=${segment}` : base;
}

// ─── Data shapes (mirror API doltech) ────────────────────────────────────────

export interface GrammarTopic {
  id: string;
  topicId: GrammarTopicId;
  imageTopicUrl?: string;
}

/** 1 bài lý thuyết / bài tập (doltech blogPageDTO item). */
export interface GrammarLesson {
  id: string;
  /** Path nội bộ wakii của trang bài (GRAMMAR_DETAIL_BASE/<slug>). */
  url?: string;
  dol: { title: string; description: string };
  grammarTopic: { topicId: GrammarTopicId };
  grammarAuthor?: { name: string; shortDescription?: string };
  lastModifiedAt?: string;
  totalViews?: number;
  status?: ReadDoStatus;
  unListed?: boolean;
}

/** doltech envelope list — theoryList.data / exerciseList.data. */
export interface GrammarListEnvelope<T> {
  content: T[];
  totalElements: number;
  totalPages: number;
  number: number;
  size: number;
}

export interface GrammarPageEnvelope<T> {
  data: GrammarListEnvelope<T>;
}

// ─── Mock corpus ─────────────────────────────────────────────────────────────

export const FIXTURE_TOPICS: GrammarTopic[] = (
  Object.keys(GrammarTopicTypeContent) as GrammarTopicId[]
).map((topicId, i) => ({ id: `topic-${i + 1}`, topicId }));

const iso = (d: string) => new Date(d).toISOString();

const THEORY_LESSONS: GrammarLesson[] = [
  {
    id: 't-1',
    url: `${GRAMMAR_DETAIL_BASE}/thi-hien-tai-don`,
    dol: { title: 'Thì hiện tại đơn: công thức, dấu hiệu và bài tập', description: 'Cấu trúc thì hiện tại đơn khẳng định — phủ định — nghi vấn, kèm dấu hiệu nhận biết "every day", "usually".' },
    grammarTopic: { topicId: GrammarTopicTypeEnum.CAC_THI_TRONG_TIENG_ANH },
    grammarAuthor: { name: 'DOL Grammar Team', shortDescription: 'Đội ngũ biên soạn ngữ pháp DOL.' },
    lastModifiedAt: iso('2026-10-12'),
    totalViews: 15200,
    status: ReadDoStatusEnum.COMPLETED,
  },
  {
    id: 't-2',
    url: `${GRAMMAR_DETAIL_BASE}/thi-hien-tai-tiep-dien`,
    dol: { title: 'Thì hiện tại tiếp diễn: khi nào dùng "be + V-ing"', description: 'Phân biệt hiện tại tiếp diễn với hiện tại đơn qua các trạng thái động từ không dùng tiếp diễn.' },
    grammarTopic: { topicId: GrammarTopicTypeEnum.CAC_THI_TRONG_TIENG_ANH },
    grammarAuthor: { name: 'DOL Grammar Team' },
    lastModifiedAt: iso('2026-10-14'),
    totalViews: 9800,
  },
  {
    id: 't-3',
    url: `${GRAMMAR_DETAIL_BASE}/danh-tu-dem-duoc-va-khong-dem-duoc`,
    dol: { title: 'Danh từ đếm được và không đếm được', description: 'Quy tắc many/much, few/little và các danh từ vừa đếm được vừa không đếm được thường gặp.' },
    grammarTopic: { topicId: GrammarTopicTypeEnum.DANH_TU },
    grammarAuthor: { name: 'DOL Grammar Team' },
    lastModifiedAt: iso('2026-10-18'),
    totalViews: 4600,
    status: ReadDoStatusEnum.IN_PROGRESS,
  },
  {
    id: 't-4',
    url: `${GRAMMAR_DETAIL_BASE}/mao-tu-a-an-the`,
    dol: { title: 'Mạo từ a, an, the — dùng khi nào?', description: 'Nguyên tắc chọn a/an theo âm, cách dùng "the" cho vật xác định và trường hợp bỏ mạo từ.' },
    grammarTopic: { topicId: GrammarTopicTypeEnum.MAO_TU },
    lastModifiedAt: iso('2026-10-20'),
    totalViews: 3100,
  },
  {
    id: 't-5',
    url: `${GRAMMAR_DETAIL_BASE}/menh-de-quan-he`,
    dol: { title: 'Mệnh đề quan hệ: who, whom, whose, which', description: 'Rút gọn mệnh đề quan hệ và phân biệt đại từ quan hệ với trạng từ quan hệ.' },
    grammarTopic: { topicId: GrammarTopicTypeEnum.MENH_DE },
    grammarAuthor: { name: 'Wakii Editor' },
    lastModifiedAt: iso('2026-10-22'),
    totalViews: 2750,
  },
  {
    id: 't-6',
    url: `${GRAMMAR_DETAIL_BASE}/cau-truc-cau-be-main-clauses`,
    dol: { title: 'Cấu trúc câu đơn — câu ghép — câu phức', description: 'Nhận diện mệnh đề chính và mệnh đề phụ để viết câu dài không sai ngữ pháp.' },
    grammarTopic: { topicId: GrammarTopicTypeEnum.CAU_TRUC_CAU },
    lastModifiedAt: iso('2026-10-25'),
    totalViews: 1900,
  },
];

const EXERCISE_LESSONS: GrammarLesson[] = [
  {
    id: 'e-1',
    url: `${GRAMMAR_DETAIL_BASE}/bai-tap-thi-hien-tai-don`,
    dol: { title: 'Bài tập thì hiện tại đơn (20 câu)', description: 'Chia động từ trong ngoặc ở thì hiện tại đơn — từ cơ bản đến nâng cao có đáp án.' },
    grammarTopic: { topicId: GrammarTopicTypeEnum.CAC_THI_TRONG_TIENG_ANH },
    lastModifiedAt: iso('2026-10-13'),
    totalViews: 8300,
    status: ReadDoStatusEnum.COMPLETED,
  },
  {
    id: 'e-2',
    url: `${GRAMMAR_DETAIL_BASE}/bai-tap-danh-tu`,
    dol: { title: 'Bài tập danh từ đếm được / không đếm được', description: 'Chọn many/much/few/little đúng ngữ cảnh trong 15 câu trắc nghiệm.' },
    grammarTopic: { topicId: GrammarTopicTypeEnum.DANH_TU },
    lastModifiedAt: iso('2026-10-15'),
    totalViews: 5200,
    status: ReadDoStatusEnum.IN_PROGRESS,
  },
  {
    id: 'e-3',
    url: `${GRAMMAR_DETAIL_BASE}/bai-tap-mao-tu`,
    dol: { title: 'Bài tập mạo từ a, an, the', description: 'Điền mạo từ phù hợp — luyện âm nhận biết a/an và trường hợp đặc biệt "the".' },
    grammarTopic: { topicId: GrammarTopicTypeEnum.MAO_TU },
    lastModifiedAt: iso('2026-10-17'),
    totalViews: 3400,
  },
  {
    id: 'e-4',
    url: `${GRAMMAR_DETAIL_BASE}/bai-tap-menh-de-quan-he`,
    dol: { title: 'Bài tập mệnh đề quan hệ có đáp án', description: 'Ghép câu dùng đại từ quan hệ + bài rút gọn mệnh đề ở dạng chủ động và bị động.' },
    grammarTopic: { topicId: GrammarTopicTypeEnum.MENH_DE },
    lastModifiedAt: iso('2026-10-21'),
    totalViews: 2100,
  },
  {
    id: 'e-5',
    url: `${GRAMMAR_DETAIL_BASE}/bai-tap-cau-truc-cau`,
    dol: { title: 'Bài tập câu ghép và câu phức', description: 'Nối câu dùng liên từ phối hợp và liên từ phụ thuộc, tránh comma splice.' },
    grammarTopic: { topicId: GrammarTopicTypeEnum.CAU_TRUC_CAU },
    lastModifiedAt: iso('2026-10-24'),
    totalViews: 1250,
  },
  {
    id: 'e-6',
    url: `${GRAMMAR_DETAIL_BASE}/bai-tap-gioi-tu`,
    dol: { title: 'Bài tập giới từ in, on, at', description: 'Phân biệt giới từ thời gian và địa điểm qua 18 câu nhanh.' },
    grammarTopic: { topicId: GrammarTopicTypeEnum.GIOI_TU },
    lastModifiedAt: iso('2026-10-26'),
    totalViews: 990,
  },
];

/** Bộ lọc dùng chung (doltech getLandingGrammarTheoryListing topicId/page). */
function filterLessons(lessons: GrammarLesson[], topicId?: GrammarTopicId): GrammarLesson[] {
  return topicId ? lessons.filter((l) => l.grammarTopic.topicId === topicId) : lessons;
}

function envelope<T>(items: T[], page: number, size: number): GrammarPageEnvelope<T> {
  const start = page * size;
  return {
    data: {
      content: items.slice(start, start + size),
      totalElements: items.length,
      totalPages: Math.max(1, Math.ceil(items.length / size)),
      number: page,
      size,
    },
  };
}

/** doltech getLandingGrammarTopicListing — topicList.data. */
export function getGrammarTopics(): { data: GrammarTopic[] } {
  return { data: FIXTURE_TOPICS };
}

/** doltech getLandingGrammarTheoryListing — page index 0-based. */
export function getGrammarTheoryListing(params: {
  page?: number;
  size?: number;
  topicId?: GrammarTopicId;
} = {}): GrammarPageEnvelope<GrammarLesson> {
  const { page = 0, size = 5, topicId } = params;
  return envelope(filterLessons(THEORY_LESSONS, topicId), page, size);
}

/** doltech getLandingGrammarExerciseListing. */
export function getGrammarExerciseListing(params: {
  page?: number;
  size?: number;
  topicId?: GrammarTopicId;
} = {}): GrammarPageEnvelope<GrammarLesson> {
  const { page = 0, size = 5, topicId } = params;
  return envelope(filterLessons(EXERCISE_LESSONS, topicId), page, size);
}

/** doltech getTheoryLatestLandingGrammar({size}) — trang chủ, không lọc topic. */
export function getGrammarLatestLessons(
  type: 'theory' | 'exercise',
  size = 10,
): GrammarLesson[] {
  const source = type === 'theory' ? THEORY_LESSONS : EXERCISE_LESSONS;
  return source.slice(0, size);
}

/** doltech getSeoPageLandingGrammarByUrl — bài theo path (chi tiết). */
export function getGrammarLessonByUrl(
  url: string,
): { lesson: GrammarLesson; type: 'theory' | 'exercise' } | null {
  const lesson = THEORY_LESSONS.find((l) => l.url === url);
  if (lesson) return { lesson, type: 'theory' };
  const exercise = EXERCISE_LESSONS.find((l) => l.url === url);
  if (exercise) return { lesson: exercise, type: 'exercise' };
  return null;
}

/** doltech relatedBlogs/relateTopics cho trang chi tiết. */
export function getGrammarRelated(lesson: GrammarLesson, type: 'theory' | 'exercise'): {
  relatedBlogs: GrammarLesson[];
  relateTopics: GrammarLesson[];
} {
  const relatedBlogs = EXERCISE_LESSONS.filter(
    (l) => l.id !== lesson.id && l.grammarTopic.topicId === lesson.grammarTopic.topicId,
  );
  const fallbackExercises = relatedBlogs.length > 0 ? relatedBlogs : EXERCISE_LESSONS.slice(0, 2);
  const relateTopics = THEORY_LESSONS.filter(
    (l) => l.id !== lesson.id && l.grammarTopic.topicId === lesson.grammarTopic.topicId,
  );
  const source = type === 'theory' ? THEORY_LESSONS : EXERCISE_LESSONS;
  const fallbackTopics = relateTopics.length > 0
    ? relateTopics
    : source.filter((l) => l.id !== lesson.id).slice(0, 2);
  return { relatedBlogs: fallbackExercises, relateTopics: fallbackTopics };
}

// ─── Search (doltech postElasticSearchResult — elastic style) ────────────────

export interface GrammarSearchResultItem {
  id: string;
  name: SearchFieldName;
  url: SearchFieldUrl;
  summary: string;
  type: 'theory' | 'exercise';
  topicId: GrammarTopicId;
}

interface SearchFieldName {
  raw: string;
  snippet?: string;
}
interface SearchFieldUrl {
  raw: string;
}

/** doltech getElasticSearchResult — gợi ý khi không tìm thấy (bài phổ biến). */
export function getGrammarSuggestions(size = 3): Array<{ name: string; url: string }> {
  return THEORY_LESSONS.slice(0, size).map((l) => ({ name: l.dol.title, url: l.url ?? GRAMMAR_THEORY_PATH }));
}

export function searchGrammar(params: {
  q?: string;
  page?: number;
  size?: number;
}): { meta: { page: { current: number; size: number; total_results: number; total_pages: number } }; results: GrammarSearchResultItem[] } {
  const { q = '', page = 1, size = 5 } = params;
  const term = q.trim().toLowerCase();
  if (!term) {
    return { meta: { page: { current: page, size, total_results: 0, total_pages: 0 } }, results: [] };
  }
  const matched: GrammarSearchResultItem[] = [...THEORY_LESSONS, ...EXERCISE_LESSONS]
    .filter(
      (l) =>
        l.dol.title.toLowerCase().includes(term) ||
        l.dol.description.toLowerCase().includes(term) ||
        GrammarTopicTypeContent[l.grammarTopic.topicId].toLowerCase().includes(term),
    )
    .map((l) => ({
      id: l.id,
      name: { raw: l.dol.title },
      url: { raw: l.url ?? GRAMMAR_THEORY_PATH },
      summary: l.dol.description,
      type: THEORY_LESSONS.some((t) => t.id === l.id) ? ('theory' as const) : ('exercise' as const),
      topicId: l.grammarTopic.topicId,
    }));
  const start = (page - 1) * size;
  return {
    meta: {
      page: {
        current: page,
        size,
        total_results: matched.length,
        total_pages: Math.ceil(matched.length / size),
      },
    },
    results: matched.slice(start, start + size),
  };
}

// ─── SEO urlInfo từng trang ──────────────────────────────────────────────────

export function grammarHomeUrlInfo(): UrlInfo {
  return {
    metadata: {},
    canonical: '/grammar',
    seo: {
      dol: {
        // CMS trả HTML (dangerouslySetInnerHTML như doltech SectionHomeHero).
        title: 'Học <span class="highlight">ngữ pháp tiếng Anh</span> online miễn phí',
        description:
          'Lý thuyết và bài tập ngữ pháp tiếng Anh đầy đủ, dễ hiểu, có tiến độ học tập được lưu lại — miễn phí cho mọi người.',
      },
      social: {
        title: 'DOL Grammar — Học ngữ pháp tiếng Anh online miễn phí',
        description: 'Lý thuyết và bài tập ngữ pháp tiếng Anh đầy đủ, dễ hiểu.',
      },
      google: {
        noIndex: false,
        schemas: [{ '@type': 'WebSite', name: 'DOL Grammar', url: '/grammar' }],
        schemaHtml:
          '<script type="application/ld+json">{"@context":"https://schema.org","@type":"WebSite","name":"DOL Grammar"}</script>',
      },
    },
  };
}

export function grammarLessonListUrlInfo(type: 'theory' | 'exercise'): UrlInfo {
  const isTheory = type === 'theory';
  return {
    metadata: {},
    canonical: isTheory ? GRAMMAR_THEORY_PATH : GRAMMAR_EXERCISE_PATH,
    seo: {
      dol: {
        // SectionLessonHero: tocTitle ưu tiên hơn title (doltech blogPageData).
        tocTitle: isTheory ? 'Lý thuyết Ngữ pháp' : 'Bài tập Ngữ pháp',
        title: isTheory ? 'Lý thuyết Ngữ pháp' : 'Bài tập Ngữ pháp',
        description: isTheory
          ? 'Toàn bộ bài học lý thuyết ngữ pháp tiếng Anh được phân loại theo chủ đề, kèm bài tập đi liền sau mỗi bài.'
          : 'Bài tập ngữ pháp tiếng Anh theo từng chủ đề, có đáp án và tiến độ làm bài được lưu lại.',
      },
      social: {
        title: isTheory ? 'Lý thuyết Ngữ pháp - DOL Grammar' : 'Bài tập Ngữ pháp - DOL Grammar',
        description: isTheory
          ? 'Học lý thuyết ngữ pháp tiếng Anh theo chủ đề.'
          : 'Luyện bài tập ngữ pháp tiếng Anh theo chủ đề.',
      },
      google: { noIndex: false },
    },
  };
}

/** Trang chi tiết bài — canonical theo path bài. */
export function grammarLessonUrlInfo(lesson: GrammarLesson): UrlInfo {
  return {
    metadata: {},
    canonical: lesson.url ?? GRAMMAR_THEORY_PATH,
    seo: {
      dol: {
        title: lesson.dol.title,
        description: lesson.dol.description,
      },
      social: { title: lesson.dol.title, description: lesson.dol.description },
      google: { noIndex: false },
    },
  };
}

/** Trang tìm kiếm — doltech NextSeo noindex nofollow. */
export function grammarSearchUrlInfo(q?: string): UrlInfo {
  const title = q ? `Tìm kiếm "${q}" - DOL Grammar` : 'Tìm kiếm - DOL Grammar';
  return {
    metadata: {},
    canonical: GRAMMAR_SEARCH_RESULT_PATH,
    seo: {
      dol: { title },
      social: { title },
      google: { noIndex: true, noFollow: true },
    },
  };
}
