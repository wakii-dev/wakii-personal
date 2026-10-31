// tests/dictionary.test.tsx — contract tests site dictionary (pattern
// tests/blog.test.tsx): render trang chủ (hero + từ mới + highlights +
// advantages), trang kết quả tìm kiếm (list + empty), SearchBox (Enter route +
// popup gợi ý), SEO (title/canonical/robots noindex cho trang search).
// Data là MOCK CỤC BỘ trong lib/dictionary-lib.ts — test khẳng định đúng shape.
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DictionarySearchBox } from '../components/dictionary-SearchBox';
import {
  DICTIONARY_SEARCH_RESULT_PATH,
  getDictionaryNewWords,
  getDictionaryStatistics,
  getWordUrl,
  searchDictionary,
} from '../lib/dictionary-lib';
import { buildSeoMeta } from '../lib/seo';
import DictionaryIndexPage from '../pages/dictionary/index';
import DictionarySearchPage from '../pages/dictionary/tim-kiem';

const pushMock = vi.fn();

vi.mock('next/router', () => ({
  useRouter: () => ({
    push: pushMock,
    replace: vi.fn(),
    asPath: '/dictionary',
    query: {},
  }),
}));

beforeEach(() => {
  pushMock.mockClear();
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

// ─── 1. Trang chủ lookup ─────────────────────────────────────────────────────

describe('dictionary home — render từ mock lib (getDictionaryHomePageUrl parity)', () => {
  it('hero DOL Dictionary + mô tả + search box', () => {
    render(
      <DictionaryIndexPage
        dictionaryNewWords={getDictionaryNewWords(6)}
        dictionaryStatictics={getDictionaryStatistics()}
        seo={buildSeoMeta(
          {
            canonical: '/dictionary',
            seo: {
              dol: { title: 'DOL Dictionary' },
            },
          },
          'DOL Dictionary',
          '/dictionary',
        )}
        ogImageAlt="DOL Dictionary"
      />,
    );

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('DOL Dictionary');
    expect(
      screen.getByText(/Từ điển Việt - Anh chính xác nhất, chi tiết nhất\./),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('searchbox', { name: 'Nhập từ bạn cần tìm' }),
    ).toBeInTheDocument();
  });

  it('Khám phá các từ mới nhất — 6 word cards (vi + en) link đúng từ', () => {
    render(
      <DictionaryIndexPage
        dictionaryNewWords={getDictionaryNewWords(6)}
        dictionaryStatictics={getDictionaryStatistics()}
        seo={buildSeoMeta({ canonical: '/dictionary', seo: { dol: { title: 'DOL Dictionary' } } }, 'DOL Dictionary', '/dictionary')}
        ogImageAlt="DOL Dictionary"
      />,
    );

    expect(screen.getByText('Khám phá các từ mới nhất')).toBeInTheDocument();
    expect(screen.getAllByText('xin chào').length).toBeGreaterThan(0);
    expect(screen.getByText('hello')).toBeInTheDocument();
    expect(screen.getByText('pronunciation')).toBeInTheDocument();
    // word card link qua getWordUrl → trang tìm kiếm theo từ (không dead-link)
    const cardLink = screen.getAllByRole('link', { name: /xin chào/i })[0];
    expect(cardLink).toHaveAttribute('href', `${DICTIONARY_SEARCH_RESULT_PATH}?q=${encodeURIComponent('xin chào')}`);
  });

  it('Highlights band — 16,000/26,000/36,000 (numeral 0,0 parity) + text doltech', () => {
    render(
      <DictionaryIndexPage
        dictionaryNewWords={getDictionaryNewWords(6)}
        dictionaryStatictics={getDictionaryStatistics()}
        seo={buildSeoMeta({ canonical: '/dictionary', seo: { dol: { title: 'DOL Dictionary' } } }, 'DOL Dictionary', '/dictionary')}
        ogImageAlt="DOL Dictionary"
      />,
    );

    expect(
      screen.getByText('DOL English tự hào đem đến từ điển Việt - Anh tốt nhất'),
    ).toBeInTheDocument();
    for (const number of ['16,000', '26,000', '36,000']) {
      expect(screen.getByText(number)).toBeInTheDocument();
    }
    for (const label of ['Từ vựng', 'Ví dụ', 'Ghi chú']) {
      expect(screen.getByText(label)).toBeInTheDocument();
    }
  });

  it('Advantages — 3 card text 1:1 doltech HARD_DATA', () => {
    render(
      <DictionaryIndexPage
        dictionaryNewWords={getDictionaryNewWords(6)}
        dictionaryStatictics={getDictionaryStatistics()}
        seo={buildSeoMeta({ canonical: '/dictionary', seo: { dol: { title: 'DOL Dictionary' } } }, 'DOL Dictionary', '/dictionary')}
        ogImageAlt="DOL Dictionary"
      />,
    );

    expect(
      screen.getByText('Nhiều từ Tiếng Việt được dịch nghĩa chính xác nhất'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Ví dụ cụ thể được DOL tự viết riêng cho từng từ'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Mỗi từ đều có Ghi chú riêng về cách sử dụng'),
    ).toBeInTheDocument();
  });
});

// ─── 2. Trang kết quả tìm kiếm ───────────────────────────────────────────────

describe('dictionary search — searchDictionary + list/empty', () => {
  it('searchDictionary match theo từ VN/EN/nghĩa và truncate theo page/size', () => {
    const found = searchDictionary({ query: 'từ vựng', page: 1, size: 10 });
    expect(found.results).toHaveLength(1);
    expect(found.results[0].vi_word.raw).toBe('từ vựng');
    expect(found.results[0].url.raw).toBe('/dictionary/tu/vocabulary');

    const enMatch = searchDictionary({ query: 'HELLO' });
    expect(enMatch.results[0].id).toBe('w-hello');

    const none = searchDictionary({ query: 'không-tồn-tại-xyz' });
    expect(none.results).toHaveLength(0);
    expect(none.meta.page.total_results).toBe(0);
  });

  it('trang search render count + cards (SearchResultModule parity)', () => {
    const results = searchDictionary({ query: 'từ', page: 1, size: 10 }).results;
    render(<DictionarySearchPage query={{ q: 'từ' }} results={results} seo={buildSeoMeta({ canonical: '/dictionary/tim-kiem', seo: { dol: { title: 'Tìm kiếm "từ"' } } }, 'Tìm kiếm', '/dictionary/tim-kiem')} ogImageAlt="search" />);

    expect(screen.getByText(/kết quả tìm kiếm liên quan đến từ khoá/)).toBeInTheDocument();
    expect(screen.getByText('“từ”')).toBeInTheDocument();
    // header nhỏ giữ brand + ô search prefilled
    expect(screen.getByRole('searchbox', { name: 'Nhập từ bạn cần tìm' })).toHaveValue('từ');
  });

  it('0 kết quả → SearchEmptyResult text doltech', () => {
    render(
      <DictionarySearchPage
        query={{ q: 'zzz-không-có' }}
        results={[]}
        seo={buildSeoMeta({ canonical: '/dictionary/tim-kiem' }, 'Tìm kiếm', '/dictionary/tim-kiem')}
        ogImageAlt="search"
      />,
    );
    expect(
      screen.getByText(/Rất tiếc, DOL không tìm thấy từ nào trùng khớp với từ khóa/),
    ).toBeInTheDocument();
    expect(screen.getByText('“zzz-không-có”')).toBeInTheDocument();
  });
});

// ─── 3. SearchBox — Enter + popup gợi ý ─────────────────────────────────────

describe('DictionarySearchBox — InlineSearchWithAutocomplete parity', () => {
  it('Enter khi khớp exact vi_word → push trang từ (getWordUrl)', () => {
    render(<DictionarySearchBox />);
    const input = screen.getByRole('searchbox', { name: 'Nhập từ bạn cần tìm' });
    fireEvent.change(input, { target: { value: 'xin chào' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(pushMock).toHaveBeenCalledWith(`${DICTIONARY_SEARCH_RESULT_PATH}?q=${encodeURIComponent('xin chào')}`);
  });

  it('Enter không exact match → push trang search ?q=', () => {
    render(<DictionarySearchBox />);
    const input = screen.getByRole('searchbox', { name: 'Nhập từ bạn cần tìm' });
    fireEvent.change(input, { target: { value: 'vữnng' } }); // không khớp exact → route search
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(pushMock).toHaveBeenCalledWith({
      pathname: DICTIONARY_SEARCH_RESULT_PATH,
      query: { q: 'vữnng' },
    });
  });

  it('gõ chữ → popup gợi ý link từ; nút xoá clear value', () => {
    render(<DictionarySearchBox />);
    const input = screen.getByRole('searchbox', { name: 'Nhập từ bạn cần tìm' });
    fireEvent.change(input, { target: { value: 'cảm' } });
    // gợi ý 'cảm ơn' xuất hiện trong popup
    expect(screen.getAllByText('cảm ơn').length).toBeGreaterThan(0);
    const clear = screen.getByRole('button', { name: 'Xoá từ khoá' });
    fireEvent.click(clear);
    expect(input).toHaveValue('');
  });

  it('maxLength = SEARCH_QUERY_MAX_LENGTH (100) như doltech search-api', () => {
    render(<DictionarySearchBox />);
    expect(screen.getByRole('searchbox', { name: 'Nhập từ bạn cần tìm' })).toHaveAttribute(
      'maxlength',
      '100',
    );
  });
});

// ─── 4. SEO ──────────────────────────────────────────────────────────────────

describe('dictionary SEO — head từ urlInfo', () => {
  it('home: title/description/canonical + JSON-LD verbatim + og:site_name', () => {
    render(<DictionaryIndexPage
      dictionaryNewWords={getDictionaryNewWords(6)}
      dictionaryStatictics={getDictionaryStatistics()}
      seo={buildSeoMeta(
        {
          canonical: '/dictionary',
          seo: {
            dol: { title: 'Từ điển Việt - Anh chính xác nhất, chi tiết nhất. DOL Dictionary' },
            google: { schemaHtml: '<script type="application/ld+json">{"@type":"WebSite"}</script>' },
          },
        },
        'DOL Dictionary',
        '/dictionary',
      )}
      ogImageAlt="DOL Dictionary"
    />);

    expect(document.title).toBe('Từ điển Việt - Anh chính xác nhất, chi tiết nhất. DOL Dictionary');
    expect(document.querySelector('link[rel="canonical"]')).toHaveAttribute(
      'href',
      'http://localhost:3000/dictionary',
    );
    const ldJson = document.querySelector('script[type="application/ld+json"]');
    expect(ldJson?.textContent).toContain('"@type":"WebSite"');
    expect(
      document.querySelector('meta[property="og:site_name"]'),
    ).toHaveAttribute('content', 'Từ điển Việt - Anh chính xác nhất, chi tiết nhất.');
  });

  it('search page: robots noindex,nofollow (doltech NextSeo noindex)', () => {
    render(
      <DictionarySearchPage
        query={{ q: 'abc' }}
        results={[]}
        seo={buildSeoMeta(
          { canonical: '/dictionary/tim-kiem', seo: { dol: { title: 'Tìm kiếm "abc"' }, google: { noIndex: true, noFollow: true } } },
          'Tìm kiếm',
          '/dictionary/tim-kiem',
        )}
        ogImageAlt="search"
      />,
    );
    expect(document.title).toBe('Tìm kiếm "abc"');
    expect(document.querySelector('meta[name="robots"]')).toHaveAttribute(
      'content',
      'noindex,nofollow',
    );
  });
});
