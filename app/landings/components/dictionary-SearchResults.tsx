// components/dictionary-SearchResults.tsx — port SearchResultList (đếm kết quả +
// list) + CardSearchResult (ảnh 64/72 + title snippet <em> highlight + mô tả 2
// dòng) + SearchEmptyResult (Rất tiếc, DOL không tìm thấy... + empty image).
import Link from 'next/link';
import type { DictionarySearchResultItem } from '../lib/dictionary-lib';
import { getWordUrl } from '../lib/dictionary-lib';

const CardSearchResult = ({ item }: { item: DictionarySearchResultItem }) => {
  const href = getWordUrl(item.url.raw);
  return (
    <div className="card-search-result">
      <div className="card-content">
        <Link href={href} aria-label={item.vi_word.raw}>
          <div className="image-wrapper" aria-hidden="true">
            {(item.vi_word.raw || '?').charAt(0).toUpperCase()}
          </div>
        </Link>
        <div className="info-wrapper">
          <Link href={href}>
            <p className="title">
              <span
                /* doltech HighLight — snippet <em> highlight verbatim */
                dangerouslySetInnerHTML={{
                  __html: item.vi_word.snippet ?? item.vi_word.raw,
                }}
              />
            </p>
          </Link>
          <p className="description">
            {item.vn_definition.snippet ?? item.vn_definition.raw}
          </p>
        </div>
      </div>
    </div>
  );
};

export interface SearchResultListProps {
  query: { q?: string };
  searchResults?: DictionarySearchResultItem[];
}

export const SearchResultList = ({ query, searchResults = [] }: SearchResultListProps) => {
  return (
    <div className="search-result-list">
      <div className="search-wrapper">
        <p className="txt-search-result">
          <b>{searchResults.length}</b> kết quả tìm kiếm liên quan đến từ khoá <b>“{query?.q}”</b>
        </p>
        <div className="list">
          {searchResults.map((item) => (
            <CardSearchResult key={item.id} item={item} />
          ))}
        </div>
      </div>
    </div>
  );
};

export const SearchEmptyResult = ({ query }: { query: { q?: string } }) => {
  return (
    <div className="search-empty-result">
      <div className="search-wrapper">
        <p className="text">
          Rất tiếc, DOL không tìm thấy từ nào trùng khớp với từ khóa <b>“{query?.q}”</b>
        </p>
        <div className="image-wrapper" aria-hidden="true">
          🔎
        </div>
      </div>
    </div>
  );
};
