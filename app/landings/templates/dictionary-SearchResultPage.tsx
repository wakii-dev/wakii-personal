// templates/dictionary-SearchResultPage.tsx — port SearchResultModule
// (DictionarySearchHeaderSmall(query) + DictionarySearchResultList(query):
// loading spinner / empty / list) bọc trong DictionaryLayout. Wakii resolve data
// ngay trong getServerSideProps (mock lib) — không có loading state client.
import { DictionaryLayout } from '../components/dictionary-Layout';
import {
  DictionarySearchHeaderSmall,
} from '../components/dictionary-HomeSections';
import { SearchEmptyResult, SearchResultList } from '../components/dictionary-SearchResults';
import type { DictionarySearchResultItem } from '../lib/dictionary-lib';

export interface DictionarySearchResultPageProps {
  query: { q?: string };
  results: DictionarySearchResultItem[];
}

/** Port SearchResultModule — data resolve xong: empty hoặc list. */
export const DictionarySearchResultPage = ({ query, results }: DictionarySearchResultPageProps) => {
  return (
    <DictionaryLayout>
      <div className="search-result-module">
        <DictionarySearchHeaderSmall query={query} />
        <div className="dictionary-search-result-list">
          <div className="search-result-section">
            {results.length === 0 ? (
              <SearchEmptyResult query={query} />
            ) : (
              <SearchResultList query={query} searchResults={results} />
            )}
          </div>
        </div>
      </div>
    </DictionaryLayout>
  );
};
