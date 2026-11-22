// domain/compose.ts — page composition: THE domain logic of content-svc.
//
// 1) resolvePage — locale/region variant resolution với fallback chain (doltech
//    chạy page-management / -china / -global là 3 HOST khác nhau trên CÙNG model
//    — wakii gom thành 2 trục variant trên 1 service; landing port hỏi
//    (slug, locale, region) và nhận variant khớp nhất thay vì 404 cứng):
//      (slug, locale, region) → (slug, defLocale, region) → (slug, locale, defRegion)
//      → (slug, defLocale, defRegion)
//    Chỉ PUBLISHED page được trả (unpublished/editing = 404 ở route — preview là
//    việc của write side, chưa trong scope scaffold).
//
// 2) composeDictionaryDetail — gắn suggestions (doltech gọi search-service riêng
//    qua fetchDictionarySuggest; scaffold compose TỪ CHÍNH relatives của entry
//    — single-source, thay được bằng search-svc khi port sâu hơn).
//
// 3) searchDictionary — typeahead match (prefix trên word/viWord trước, substring
//    sau) — port shape fetchDictionarySuggest {query, size} → results[].
import type {
  DictionaryEntryRecord,
  DictionaryRelative,
  DictionaryWordLite,
  PageRecord,
} from './types.js';

export type { DictionaryWordLite };

export interface PageQuery {
  slug: string;
  locale: string;
  region: string;
}

export function resolvePage(
  pages: PageRecord[],
  query: PageQuery,
  defaults: { locale: string; region: string },
): PageRecord | null {
  const candidates = [
    [query.locale, query.region],
    [defaults.locale, query.region],
    [query.locale, defaults.region],
    [defaults.locale, defaults.region],
  ] as const;

  for (const [locale, region] of candidates) {
    const hit = pages.find(
      (p) => p.slug === query.slug && p.locale === locale && p.region === region && p.status === 'published',
    );
    if (hit) return hit;
  }
  return null;
}

export interface DictionaryDetail extends DictionaryEntryRecord {
  suggestions: DictionaryRelative[];
}

export function composeDictionaryDetail(entry: DictionaryEntryRecord): DictionaryDetail {
  // Suggestions = relatives (đã stored, doltech detail.relative) — cắt theo
  // giới hạn typeahead landing (fetchDictionarySuggest size 6, filter trùng).
  const suggestions = entry.relatives.slice(0, 6);
  return { ...entry, suggestions };
}

export function toLite(e: DictionaryEntryRecord | DictionaryRelative): DictionaryWordLite {
  return { slug: e.slug, word: e.word, viWord: e.viWord, ...(e.pronunciation ? { pronunciation: e.pronunciation } : {}) };
}

export function searchDictionary(
  entries: DictionaryEntryRecord[],
  q: string,
  size: number,
): DictionaryWordLite[] {
  const needle = q.trim().toLowerCase();
  if (needle === '') return [];
  const scored: { lite: DictionaryWordLite; score: number }[] = [];
  for (const e of entries) {
    const word = e.word.toLowerCase();
    const vi = e.viWord.toLowerCase();
    let score = 0;
    if (word === needle) score = 4;
    else if (word.startsWith(needle)) score = 3;
    else if (vi === needle) score = 3;
    else if (vi.startsWith(needle)) score = 2;
    else if (word.includes(needle) || vi.includes(needle)) score = 1;
    if (score > 0) scored.push({ lite: toLite(e), score });
  }
  scored.sort((a, b) => b.score - a.score || a.lite.word.localeCompare(b.lite.word));
  return scored.slice(0, size).map((s) => s.lite);
}
