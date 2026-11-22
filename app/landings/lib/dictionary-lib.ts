// lib/dictionary-lib.ts — data + helpers cho landing dictionary (port 1:1
// doltech apps/landing-dictionary + libs/modules/lib/dictionary/landing).
// Data NGÀY 1 là MOCK CỤC BỘ (shape mirror API doltech: dictionaryNewWords,
// dictionaryStatictics, useFetchDictionaryDetail {results:[{vi_word,vn_definition,
// thumbnail,url}]} — elastic style .raw/.snippet) — khi có service tra từ thật,
// thay phần lookup bằng fetch, UI không đổi.
import type { UrlInfo } from './models';

// ─── Constants (doltech routingUrls.dictionary + search-api) ─────────────────

/** doltech SEARCH_QUERY_MAX_LENGTH (SearchEngine/api/search-api.ts). */
export const SEARCH_QUERY_MAX_LENGTH = 100;

/** doltech routingUrls.dictionary.SEARCH_RESULT — path nội bộ wakii. */
export const DICTIONARY_SEARCH_RESULT_PATH = '/dictionary/tim-kiem';

// ─── Types (mirror API shapes doltech) ───────────────────────────────────────

/** Elastic-style field: raw text + highlight snippet (`<em>`). */
export interface SearchField {
  raw: string;
  snippet?: string;
}

/** 1 từ mới nhất (doltech dictionaryNewWords item). */
export interface DictionaryNewWord {
  id: string;
  vnWord: string;
  enWord: string;
  thumbnail?: string;
  /** Path từ điển chi tiết (doltech url — xem getWordUrl). */
  url: string;
}

/** Thống kê từ điển (doltech dictionaryStatictics — DictionaryHighlights). */
export interface DictionaryStatistics {
  totalWords: number;
  totalExamples: number;
  totalNotes: number;
}

/** 1 kết quả tìm kiếm (doltech useFetchDictionaryDetail result item). */
export interface DictionarySearchResultItem {
  id: string;
  vi_word: SearchField;
  vn_definition: SearchField;
  thumbnail: SearchField;
  url: SearchField;
}

export interface DictionarySearchResponse {
  results: DictionarySearchResultItem[];
  meta: { page: { current: number; size: number; total_results: number; total_pages: number } };
}

// ─── URL helpers ─────────────────────────────────────────────────────────────
// doltech link từ ra website dictionary riêng (REACT_APP_DOL_DICTIONARY_HOST +
// url.raw). Wakii chưa có trang từ-chi-tiết trong scope (home + search) — map
// path từ → trang tìm kiếm theo đúng từ (không dead-link). Đổi GẮN dịch vụ thì
// trả `${host}/${url}` tại đây, UI giữ nguyên.

export function getWordUrl(url: string): string {
  const corpusWord = WORDS.find((w) => w.url === url);
  const q = corpusWord?.vnWord ?? decodeURIComponent(url.replace(/^.*\/tu\//, ''));
  return `${DICTIONARY_SEARCH_RESULT_PATH}?q=${encodeURIComponent(q)}`;
}

// ─── Mock corpus (copy nghĩa thực dụng VN-ANH — thay bằng corpus service) ────

const WORDS: Array<DictionaryNewWord & { definition: string }> = [
  { id: 'w-hello', vnWord: 'xin chào', enWord: 'hello', url: '/dictionary/tu/hello', definition: 'lời chào thường ngày, dùng được với mọi đối tượng.' },
  { id: 'w-thank-you', vnWord: 'cảm ơn', enWord: 'thank you', url: '/dictionary/tu/thank-you', definition: 'lời bày tỏ sự biết ơn khi nhận được giúp đỡ.' },
  { id: 'w-vocabulary', vnWord: 'từ vựng', enWord: 'vocabulary', url: '/dictionary/tu/vocabulary', definition: 'tập hợp các từ của một ngôn ngữ mà người học ghi nhớ.' },
  { id: 'w-grammar', vnWord: 'ngữ pháp', enWord: 'grammar', url: '/dictionary/tu/grammar', definition: 'hệ thống quy tắc cấu tạo câu trong một ngôn ngữ.' },
  { id: 'w-pronunciation', vnWord: 'phát âm', enWord: 'pronunciation', url: '/dictionary/tu/pronunciation', definition: 'cách đọc một từ theo chuẩn người bản xứ.' },
  { id: 'w-communication', vnWord: 'giao tiếp', enWord: 'communication', url: '/dictionary/tu/communication', definition: 'hoạt động trao đổi thông tin giữa người với người.' },
  { id: 'w-linear', vnWord: 'trục (ý tưởng)', enWord: 'linear', url: '/dictionary/tu/linear', definition: 'theo một đường thẳng, một trục — cách đặt tên phương pháp Linear Thinking.' },
  { id: 'w-practice', vnWord: 'luyện tập', enWord: 'practice', url: '/dictionary/tu/practice', definition: 'làm đi làm lại để thành thạo một kỹ năng.' },
];

/** doltech getDictionaryHomePageUrl data — 6 từ mới nhất (dictionaryNewWords). */
export function getDictionaryNewWords(size = 6): DictionaryNewWord[] {
  return WORDS.slice(0, size).map(({ definition: _definition, ...word }) => word);
}

/** doltech dictionaryStatictics — mặc định 16,000/26,000/36,000 như HIGHLIGHTS. */
export function getDictionaryStatistics(): DictionaryStatistics {
  return { totalWords: 16000, totalExamples: 26000, totalNotes: 36000 };
}

/** doltech useFetchDictionaryDetail({query, page, size}) — tìm VN + EN + nghĩa. */
export function searchDictionary(params: {
  query?: string;
  page?: number;
  size?: number;
}): DictionarySearchResponse {
  const { query = '', page = 1, size = 10 } = params;
  const q = query.trim().toLowerCase();
  if (!q) {
    return { results: [], meta: { page: { current: page, size, total_results: 0, total_pages: 0 } } };
  }
  const matched = WORDS.filter(
    (w) =>
      w.vnWord.toLowerCase().includes(q) ||
      w.enWord.toLowerCase().includes(q) ||
      w.definition.toLowerCase().includes(q),
  ).map((w) => ({
    id: w.id,
    vi_word: { raw: w.vnWord },
    vn_definition: { raw: w.definition },
    thumbnail: { raw: '' },
    url: { raw: w.url },
  }));
  const start = (page - 1) * size;
  return {
    results: matched.slice(start, start + size),
    meta: {
      page: {
        current: page,
        size,
        total_results: matched.length,
        total_pages: Math.ceil(matched.length / size),
      },
    },
  };
}

// ─── SEO urlInfo từng trang (bọc buildSeoMeta của lib/seo blog dùng lại) ─────

export function dictionaryHomeUrlInfo(): UrlInfo {
  return {
    metadata: {},
    canonical: '/dictionary',
    seo: {
      dol: {
        title: 'Từ điển Việt - Anh chính xác nhất, chi tiết nhất. DOL Dictionary',
        description:
          'Từ điển Việt - Anh chính xác nhất, chi tiết nhất. Cùng phát triển Dictionary với DOL bằng việc đề xuất thêm từ vựng nhé!',
      },
      social: {
        title: 'Từ điển Việt - Anh chính xác nhất, chi tiết nhất. DOL Dictionary',
        description: 'Tra từ Việt - Anh với ví dụ và ghi chú cách dùng riêng cho từng từ.',
      },
      google: {
        noIndex: false,
        schemas: [{ '@type': 'WebSite', name: 'DOL Dictionary', url: '/dictionary' }],
        schemaHtml:
          '<script type="application/ld+json">{"@context":"https://schema.org","@type":"WebSite","name":"DOL Dictionary"}</script>',
      },
    },
  };
}

/** Trang kết quả tìm kiếm — doltech NextSeo noindex nofollow. */
export function dictionarySearchUrlInfo(q?: string): UrlInfo {
  const title = q ? `Tìm kiếm "${q}" - DOL Dictionary` : 'Tìm kiếm - DOL Dictionary';
  return {
    metadata: {},
    canonical: DICTIONARY_SEARCH_RESULT_PATH,
    seo: {
      dol: { title },
      social: { title },
      google: { noIndex: true, noFollow: true },
    },
  };
}
