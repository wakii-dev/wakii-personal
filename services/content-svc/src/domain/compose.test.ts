// domain/compose.test.ts — unit tests cho page composition (variant fallback
// chain) + dictionary compose/search — domain logic tách khỏi HTTP layer.
import { describe, expect, it } from 'vitest';
import { composeDictionaryDetail, resolvePage, searchDictionary } from './compose.js';
import type { DictionaryEntryRecord, PageRecord } from './types.js';

const DEFAULTS = { locale: 'vi', region: 'global' };

function page(over: Partial<PageRecord>): PageRecord {
  return {
    id: 'p1',
    slug: '/',
    type: 'LANDING_HOME',
    locale: 'vi',
    region: 'global',
    status: 'published',
    title: 'Home',
    urlInfo: {},
    sections: [],
    ...over,
  };
}

describe('resolvePage — variant fallback chain', () => {
  const pages = [
    page({ id: 'vi-global', locale: 'vi', region: 'global' }),
    page({ id: 'en-global', locale: 'en', region: 'global' }),
    page({ id: 'vi-china', locale: 'vi', region: 'china' }),
  ];

  it('exact match thắng', () => {
    expect(resolvePage(pages, { slug: '/', locale: 'en', region: 'global' }, DEFAULTS)?.id).toBe('en-global');
    expect(resolvePage(pages, { slug: '/', locale: 'vi', region: 'china' }, DEFAULTS)?.id).toBe('vi-china');
  });

  it('thiếu variant → rơi theo thứ tự locale trước, region sau', () => {
    // hỏi (en, china): không có → (vi, china)? có → dùng
    expect(resolvePage(pages, { slug: '/', locale: 'en', region: 'china' }, DEFAULTS)?.id).toBe('vi-china');
  });

  it('chỉ còn default-default', () => {
    expect(resolvePage(pages, { slug: '/', locale: 'ja', region: 'mars' }, DEFAULTS)?.id).toBe('vi-global');
  });

  it('unpublished/editing KHÔNG bao giờ được trả', () => {
    const withDraft = [...pages, page({ id: 'draft', locale: 'ja', region: 'mars', status: 'editing' })];
    expect(resolvePage(withDraft, { slug: '/', locale: 'ja', region: 'mars' }, DEFAULTS)?.id).toBe('vi-global');
  });

  it('slug khác → null (404 ở route)', () => {
    expect(resolvePage(pages, { slug: '/khong-co', locale: 'vi', region: 'global' }, DEFAULTS)).toBeNull();
  });
});

describe('composeDictionaryDetail', () => {
  const entry: DictionaryEntryRecord = {
    id: 'd1',
    slug: '/tu-dien/x',
    word: 'x',
    viWord: 'x vi',
    examples: [],
    relatives: [
      { slug: '/a', word: 'a', viWord: 'a vi' },
      { slug: '/b', word: 'b', viWord: 'b vi' },
      { slug: '/c', word: 'c', viWord: 'c vi' },
      { slug: '/d', word: 'd', viWord: 'd vi' },
      { slug: '/e', word: 'e', viWord: 'e vi' },
      { slug: '/f', word: 'f', viWord: 'f vi' },
      { slug: '/g', word: 'g', viWord: 'g vi' },
    ],
    stats: {},
  };

  it('suggestions = relatives cắt tối đa 6 (typeahead limit doltech)', () => {
    const detail = composeDictionaryDetail(entry);
    expect(detail.suggestions).toHaveLength(6);
    expect(detail.suggestions[0].slug).toBe('/a');
    expect(detail.relatives).toHaveLength(7); // gốc không bị cắt
  });
});

describe('searchDictionary', () => {
  const entries: DictionaryEntryRecord[] = [
    { id: '1', slug: '/communication', word: 'communication', viWord: 'giao tiếp', examples: [], relatives: [], stats: {} },
    { id: '2', slug: '/community', word: 'community', viWord: 'cộng đồng', examples: [], relatives: [], stats: {} },
    { id: '3', slug: '/knowledge', word: 'knowledge', viWord: 'kiến thức', examples: [], relatives: [], stats: {} },
  ];

  it('empty q → không match gì', () => {
    expect(searchDictionary(entries, '  ', 6)).toEqual([]);
  });

  it('exact > prefix > substring (word + viWord)', () => {
    // 'communication' exact thắng 'community' prefix
    const r = searchDictionary(entries, 'communication', 6);
    expect(r[0].word).toBe('communication');

    // substring thấp điểm nhưng vẫn lọt
    const sub = searchDictionary(entries, 'mun', 6);
    expect(sub.map((x) => x.word)).toEqual(['communication', 'community']);
  });

  it('size cắt kết quả', () => {
    expect(searchDictionary(entries, 'comm', 1)).toHaveLength(1);
  });
});
