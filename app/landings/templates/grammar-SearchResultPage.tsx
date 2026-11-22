// templates/grammar-SearchResultPage.tsx — port GrammarLandingSearchPage:
// searchData.results rỗng → GrammarSearchResultNotFound (suggestData =
// getElasticSearchResult — bài phổ biến), ngược lại GrammarSearchResultFound.
import { GrammarLayout } from '../components/grammar-Layout';
import {
  GrammarSearchResultFound,
  GrammarSearchResultNotFound,
} from '../components/grammar-SearchResults';
import {
  GRAMMAR_SEARCH_RESULT_PATH,
  getGrammarSuggestions,
  searchGrammar,
} from '../lib/grammar-lib';

export interface GrammarSearchResultPageProps {
  query: { q?: string; page?: number };
}

export const GrammarSearchResultPage = ({ query }: GrammarSearchResultPageProps) => {
  const search = searchGrammar({ q: query.q, page: query.page || 1, size: 5 });
  const hasResults = search.results.length !== 0;

  return (
    <GrammarLayout>
      <div className="grammar-search-page">
        {hasResults ? (
          <GrammarSearchResultFound
            keyword={query.q}
            results={search.results}
            totalPages={search.meta.page.total_pages}
            currentPageNumber={search.meta.page.current}
            searchPageUrl={GRAMMAR_SEARCH_RESULT_PATH}
          />
        ) : (
          <GrammarSearchResultNotFound suggestData={getGrammarSuggestions()} />
        )}
      </div>
    </GrammarLayout>
  );
};
