// components/dictionary-SearchBox.tsx — port InlineSearchWithAutocomplete
// (doltech libs/ui/lib/figma/SearchEngine/InlineSearch): input gợi ý theo corpus
// (SEARCH_QUERY_MAX_LENGTH=100), popup autocomplete link tới trang từ, Enter →
// exact match → trang từ; không khớp → trang kết quả tìm kiếm ?q=.
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useState } from 'react';
import {
  DICTIONARY_SEARCH_RESULT_PATH,
  SEARCH_QUERY_MAX_LENGTH,
  getWordUrl,
  searchDictionary,
} from '../lib/dictionary-lib';

export interface DictionarySearchBoxProps {
  initialSearchValue?: string;
}

export const DictionarySearchBox = ({ initialSearchValue }: DictionarySearchBoxProps) => {
  const router = useRouter();
  const [value, setValue] = useState(initialSearchValue ?? '');
  const [showModel, setShowModel] = useState(false);
  const [inputFocus, setInputFocus] = useState(false);

  const results = searchDictionary({ query: value, page: 1, size: 5 }).results;

  const handleOnChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    setValue(event.target.value);
    setShowModel(event.target.value.length > 0);
  };

  const handleOnEnter = () => {
    const foundExactMatch = results.find((item) => item.vi_word.raw === value);
    if (foundExactMatch && foundExactMatch.url.raw.length > 0) {
      router.push(getWordUrl(foundExactMatch.url.raw));
      return;
    }
    router.push({ pathname: DICTIONARY_SEARCH_RESULT_PATH, query: { q: value } });
  };

  return (
    <div className={`inline-search-container${inputFocus ? ' focused' : ''}`}>
      <div className="search-wrapper">
        <input
          className="inline-search-input"
          value={value}
          maxLength={SEARCH_QUERY_MAX_LENGTH}
          onChange={handleOnChange}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              handleOnEnter();
            }
          }}
          onBlur={() => setInputFocus(false)}
          onFocus={(event) => {
            setInputFocus(true);
            if (!showModel) {
              setShowModel(event.target.value.length > 0);
            }
          }}
          type="search"
          placeholder="Nhập từ bạn cần tìm"
          aria-label="Nhập từ bạn cần tìm"
        />
        <div className="inline-search-suffix">
          {value && (
            <button
              type="button"
              className="inline-search-clear"
              aria-label="Xoá từ khoá"
              onClick={(event) => {
                event.preventDefault();
                setShowModel(false);
                setValue('');
              }}
            >
              ✕
            </button>
          )}
          <span className="inline-search-icon" aria-hidden="true">
            🔍
          </span>
        </div>
        {results.length > 0 && showModel && (
          <div className="search-popup">
            {results.map((item) =>
              item.url.raw ? (
                <Link key={item.id} href={getWordUrl(item.url.raw)}>
                  <div
                    className="search-item"
                    /* doltech render snippet highlight <em> verbatim */
                    dangerouslySetInnerHTML={{
                      __html: item.vi_word.snippet ? item.vi_word.snippet : item.vi_word.raw,
                    }}
                  />
                </Link>
              ) : null,
            )}
          </div>
        )}
      </div>
    </div>
  );
};
