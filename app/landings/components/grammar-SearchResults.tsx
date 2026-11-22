// components/grammar-SearchResults.tsx — port GrammarSearchResultFound (đếm kết
// quả + list card isShowImage + PaginationPaging ?q=&page=) +
// GrammarSearchResultNotFound (empty image + "Không tìm thấy bài viết" + gợi ý
// bài phổ biến getElasticSearchResult).
import Link from 'next/link';
import type { GrammarSearchResultItem } from '../lib/grammar-lib';
import { GrammarCardBlog } from './grammar-HomeSections';

/** PaginationPaging cho trang tìm kiếm — link SEO `/grammar/tim-kiem?q=&page=`. */
const SearchPagination = ({
  totalPages,
  currentPageNumber,
  searchPageUrl,
  keyword,
}: {
  totalPages: number;
  currentPageNumber: number;
  searchPageUrl: string;
  keyword?: string;
}) => {
  if (totalPages < 2) return null;
  const pages = Array.from({ length: totalPages }, (_, index) => index);
  return (
    <nav className="pagination" aria-label="Pagination">
      {pages.map((pageIndex) => (
        <Link
          key={pageIndex}
          href={{
            pathname: searchPageUrl,
            query: { ...(keyword ? { q: keyword } : {}), ...(pageIndex > 0 ? { page: pageIndex + 1 } : {}) },
          }}
          className={`pagination-item${pageIndex === currentPageNumber - 1 ? ' active' : ''}`}
          aria-current={pageIndex === currentPageNumber - 1 ? 'page' : undefined}
        >
          {pageIndex + 1}
        </Link>
      ))}
    </nav>
  );
};

/** ── GrammarSearchResultFound ───────────────────────────────────────────── */
export const GrammarSearchResultFound = ({
  keyword,
  results,
  totalPages,
  currentPageNumber,
  searchPageUrl,
}: {
  keyword?: string;
  results: GrammarSearchResultItem[];
  totalPages: number;
  currentPageNumber: number;
  searchPageUrl: string;
}) => {
  return (
    <div className="grammar-search-found session-lesson-listing-content">
      <p className="result-count">
        <b>{results.length}</b> kết quả tìm kiếm cho từ khóa <b>"{keyword}"</b>
      </p>
      <div className="grammar-lesson-list">
        {results.map((item, index) => (
          <div key={item.id ?? index} className="line-wrapper">
            {index !== 0 && <div className="line-divider" aria-hidden="true" />}
            <GrammarCardBlog
              type={item.type}
              isShowImage
              lesson={{
                id: item.id,
                url: item.url.raw,
                dol: { title: item.name.raw, description: item.summary },
                grammarTopic: { topicId: item.topicId },
              }}
            />
          </div>
        ))}
      </div>
      <SearchPagination
        totalPages={totalPages}
        currentPageNumber={currentPageNumber}
        searchPageUrl={searchPageUrl}
        keyword={keyword}
      />
    </div>
  );
};

/** ── GrammarSearchResultNotFound ────────────────────────────────────────── */
export const GrammarSearchResultNotFound = ({
  suggestData = [],
}: {
  suggestData?: Array<{ name: string; url: string }>;
}) => (
  <header className="grammar-search-notfound">
    <div className="image-wrapper" aria-hidden="true">
      📄
    </div>
    <div className="content">
      <p className="title">Không tìm thấy bài viết</p>
      <p className="description">
        Bạn hãy thử lại với từ khóa khác hoặc xem các bài đang phổ biến hiện nay sau đây:
      </p>
      <div className="list">
        {suggestData.map((item, index) => (
          <Link key={item.url} href={item.url} className="item-link">
            <span className="number">{index + 1}.</span>
            <span className="text">{item.name}</span>
          </Link>
        ))}
      </div>
    </div>
  </header>
);
