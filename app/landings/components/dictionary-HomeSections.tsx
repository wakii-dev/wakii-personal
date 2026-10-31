// components/dictionary-HomeSections.tsx — port 4 container trang chủ dictionary:
//   DictionarySearchHeaderBig (hero + InlineSearch), DictionaryNewWordDiscovery
//   (Khám phá các từ mới nhất — word card 84px thumb), DictionaryHighlights
//   (band xanh 16,000/26,000/36,000 + Separator), DictionaryAdvantages
//   (3 card xen kẽ txt/img — text 1:1 doltech HARD_DATA).
import Link from 'next/link';
import { Fragment } from 'react';
import {
  getWordUrl,
  type DictionaryNewWord,
  type DictionaryStatistics,
} from '../lib/dictionary-lib';
import { DictionarySearchBox } from './dictionary-SearchBox';

/** numeral('0,0') doltech — "16,000". */
export function formatNumber(value: number): string {
  return value.toLocaleString('en-US');
}

/** ── DictionarySearchHeaderBig ──────────────────────────────────────────── */
export const DictionarySearchHeaderBig = () => {
  return (
    <header className="dictionary-hero section-header">
      <div className="header-content">
        <h1 className="header-content-title">
          <span className="highlight">DOL</span> Dictionary
        </h1>
        <p className="header-content-description">
          {'Từ điển Việt - Anh chính xác nhất, chi tiết nhất.\n'}
          Cùng phát triển Dictionary với DOL bằng việc đề xuất thêm từ vựng nhé!
        </p>
        <div className="search-container">
          <DictionarySearchBox />
        </div>
      </div>
    </header>
  );
};

/** ── DictionarySearchHeaderSmall (trang kết quả) ────────────────────────── */
export const DictionarySearchHeaderSmall = ({ query }: { query?: { q?: string } }) => {
  return (
    <header className="dictionary-search-header section-header">
      <div className="header-content">
        <div className="header-content-title">
          <span className="highlight">DOL</span> Dictionary
        </div>
        <div className="search-container">
          <DictionarySearchBox initialSearchValue={query?.q} />
        </div>
      </div>
    </header>
  );
};

/** ── DictionaryNewWordDiscovery ─────────────────────────────────────────── */
const WordCard = ({ word }: { word: DictionaryNewWord }) => (
  <Link href={getWordUrl(word.url)}>
    <div className="word-card">
      <div className="image-wrapper" aria-hidden="true">
        {word.vnWord.charAt(0).toUpperCase()}
      </div>
      <div className="info-wrapper">
        <div className="txt-vi">{word.vnWord}</div>
        <div className="txt-en">{word.enWord}</div>
      </div>
    </div>
  </Link>
);

export const DictionaryNewWordDiscovery = ({ data = [] }: { data?: DictionaryNewWord[] }) => {
  return (
    <div className="dictionary-new-word-discovery">
      <div className="content-wrapper">
        <p className="section-title">Khám phá các từ mới nhất</p>
        <div className="list-words">
          {data.map((word) => (
            <WordCard key={word.id} word={word} />
          ))}
        </div>
      </div>
    </div>
  );
};

/** ── DictionaryHighlights ───────────────────────────────────────────────── */
export const DictionaryHighlights = ({ data }: { data?: DictionaryStatistics }) => {
  const highlights = [
    { id: 1, title: formatNumber(data?.totalWords ?? 0), description: 'Từ vựng' },
    { id: 2, title: formatNumber(data?.totalExamples ?? 0), description: 'Ví dụ' },
    { id: 3, title: formatNumber(data?.totalNotes ?? 0), description: 'Ghi chú' },
  ];
  return (
    <div className="dictionary-highlights">
      <div className="content-wrapper">
        <div className="col-left">
          <p className="txt-proud">DOL English tự hào đem đến từ điển Việt - Anh tốt nhất</p>
        </div>
        <div className="col-right">
          <div className="list-highlight">
            {highlights.map((highlight, index, arr) => (
              <Fragment key={highlight.id}>
                <div className="highlight-item">
                  <p className="title">{highlight.title}</p>
                  <p className="description">{highlight.description}</p>
                </div>
                {index < arr.length - 1 && <span className="highlight-separator" aria-hidden="true" />}
              </Fragment>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

/** ── DictionaryAdvantages (HARD_DATA text 1:1 doltech) ──────────────────── */
const ADVANTAGES = [
  {
    id: 1,
    className: 'txt-then-img',
    title: 'Nhiều từ Tiếng Việt được dịch nghĩa chính xác nhất',
    description:
      'Khác với các từ điển Việt - Anh thông thường. DOL xây dựng từ điển của mình theo hướng Việt - Việt - Anh giúp mang lại từ tiếng Anh có nghĩa chính xác nhất theo định nghĩa tiếng Việt của từ đang tìm kiếm.',
    icon: '中',
  },
  {
    id: 2,
    className: 'img-then-txt',
    title: 'Ví dụ cụ thể được DOL tự viết riêng cho từng từ',
    description:
      'Với mỗi từ tiếng Anh sẽ có 2-3 ví dụ tương ứng được đội ngũ học thuật của DOL viết riêng theo ngữ cảnh thường dùng của từ đó, giúp các bạn nắm được cách mà từ này được sử dụng trong câu ứng với ngữ cảnh thực tế.',
    icon: 'Aa',
  },
  {
    id: 3,
    className: 'txt-then-img',
    title: 'Mỗi từ đều có Ghi chú riêng về cách sử dụng',
    description:
      'Đây chính là phần đắt giá nhất trong từ điển của DOL, các bạn sẽ được cung cấp những lưu ý quan trọng của từ khi sử dụng cũng như cung cấp các kiến thức liên quan về những từ vựng dễ nhầm lẫn với từ đang tìm kiếm, giúp việc ghi nhớ hiệu quả hơn và sử dụng chính xác hơn.',
    icon: '✎',
  },
];

export const DictionaryAdvantages = () => {
  return (
    <div className="dictionary-advantages">
      {ADVANTAGES.map((item) => (
        <div key={item.id} className={`card ${item.className}`}>
          <div className="col-one">
            <p className="advantage-title">{item.title}</p>
            <p className="advantage-description">{item.description}</p>
          </div>
          <div className="col-two">
            <div className="image-wrapper" aria-hidden="true">
              {item.icon}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
};
