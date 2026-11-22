// tests/tuhoc.test.tsx — contract tests site tuhoc (pattern tests/grammar.test
// .tsx): render trang chủ (hero + kho đề + luyện tập + tin tức), trang giới
// thiệu (OneColumnStaticPage), liên hệ (ContactInfo), player route
// (/tuhoc/static/full-test/do-test/[id] → placeholder + CTA surface wakii
// Exams + noindex), route table resolution + SEO. Data MOCK CỤC BỘ
// lib/tuhoc-lib.ts — shape mirror API doltech.
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import {
  TUHOC_ONLINE_TEST_BOOKS,
  TUHOC_LIEN_HE,
  resolveTuhocStaticPath,
  tuhocHomeUrlInfo,
  tuhocPlayerUrlInfo,
  tuhocStaticPageUrlInfo,
  wakiiExamSurfaceUrl,
} from '../lib/tuhoc-lib';
import { buildSeoMeta } from '../lib/seo';
import TuhocIndexPage from '../pages/tuhoc/index';
import TuhocGioiThieuPage from '../pages/tuhoc/gioi-thieu';
import TuhocLienHePage from '../pages/tuhoc/lien-he';
import TuhocStaticCatchAll from '../pages/tuhoc/static/[...testPath]';

afterEach(() => {
  cleanup();
});

const urlInfo = tuhocHomeUrlInfo();

function renderHome() {
  return render(
    <TuhocIndexPage
      seoTitle={urlInfo.seo?.dol?.title ?? ''}
      seoDescription={urlInfo.seo?.dol?.description ?? ''}
      seo={buildSeoMeta(urlInfo, 'DOL IELTS Đình Lực', '/tuhoc')}
      ogImageAlt="DOL IELTS Đình Lực"
    />,
  );
}

// ─── 1. Trang chủ ────────────────────────────────────────────────────────────

describe('tuhoc home — hero + kho đề + kỹ năng + tin tức (LANDING_HOME parity)', () => {
  it('hero title CMS HTML + CTA IELTS Online Test', () => {
    renderHome();
    const h1 = screen.getByRole('heading', { level: 1 });
    expect(h1.textContent).toContain('DOL IELTS Đình Lực');
    expect(screen.getByText('Làm bài IELTS Online Test')).toBeInTheDocument();
  });

  it('section kho đề — 3 sách (home-online-test-book) + lượt thi vi-VN', () => {
    renderHome();
    for (const book of TUHOC_ONLINE_TEST_BOOKS) {
      expect(screen.getByText(book.name)).toBeInTheDocument();
    }
    // testTakers 15200 → "15.200 lượt thi" (vi-VN grouping)
    expect(screen.getByText(/15\.200 lượt thi/)).toBeInTheDocument();
    expect(screen.getByText('Kho đề IELTS Online Test')).toBeInTheDocument();
  });

  it('section luyện tập 4 kỹ năng + tin tức (home-news) + học viên (numberDisplayUser 4)', () => {
    renderHome();
    // card luyện tập + footer link trùng text → getAllByText
    expect(screen.getAllByText('IELTS Reading Practice').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText('Bài mẫu Speaking Part 1, 2, 3')).toBeInTheDocument();
    expect(screen.getByText('Kiến thức IELTS mới nhất')).toBeInTheDocument();
    expect(screen.getByText('Học viên đạt điểm mục tiêu')).toBeInTheDocument();
  });

  it('layout header nav + footer DOL ECOSYSTEM (SharedFooterV2 parity)', () => {
    renderHome();
    // nav (jsdom ẩn @media) + footer đều có text IELTS Online Test
    expect(screen.getAllByText('IELTS Online Test').length).toBeGreaterThanOrEqual(2);
    // nav-only item (section h2 trùng text → assert nav qua link ẩn @media)
    expect(screen.getAllByText('Luyện tập theo kỹ năng').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText('DOL ECOSYSTEM')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'DOL Academy' })).toBeInTheDocument();
  });
});

// ─── 2. Trang tĩnh (OneColumnStaticPage) ─────────────────────────────────────

describe('tuhoc static pages — gioi-thieu + lien-he', () => {
  it('gioi-thieu: h1 About + Linearthinking section + link tuhoc.dolenglish.vn', () => {
    render(<TuhocGioiThieuPage seo={{
      ...buildSeoMeta(
        tuhocStaticPageUrlInfo('/tuhoc/gioi-thieu', 'About | tuhoc.dolenglish.vn'),
        'About | tuhoc.dolenglish.vn',
        '/tuhoc/gioi-thieu',
      ),
    }} ogImageAlt="About" />);
    expect(
      screen.getByRole('heading', { level: 1, name: 'About tuhoc.dolenglish.vn' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Chúng tôi là ai?' })).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 3, name: 'Hệ phương pháp học Tiếng Anh Tư duy - Linearthinking' }),
    ).toBeInTheDocument();
    expect(screen.getAllByText('tuhoc.dolenglish.vn').length).toBeGreaterThan(0);
  });

  it('lien-he: ContactInfo 3 kênh (Hotline/Email/Messenger) 1:1 doltech', () => {
    render(<TuhocLienHePage seo={{
      ...buildSeoMeta(
        tuhocStaticPageUrlInfo('/tuhoc/lien-he', 'Liên hệ - DOL IELTS Đình Lực | tuhoc.dolenglish.vn'),
        'Liên hệ',
        '/tuhoc/lien-he',
      ),
    }} ogImageAlt="Liên hệ" />);
    for (const contact of TUHOC_LIEN_HE.contacts) {
      expect(screen.getByText(contact.label)).toBeInTheDocument();
      expect(screen.getByText(contact.value)).toBeInTheDocument();
    }
    expect(screen.getByText('Thông tin liên hệ')).toBeInTheDocument();
  });
});

// ─── 3. Route table static/** (thay 52 file literal doltech) ─────────────────

describe('tuhoc route table — resolveTuhocStaticPath', () => {
  it('full-test/do-test/[id] → kind do-test, ids=[id]', () => {
    const resolved = resolveTuhocStaticPath(['full-test', 'do-test', 'cam-19-1']);
    expect(resolved?.kind).toBe('do-test');
    expect(resolved?.ids).toEqual(['cam-19-1']);
    expect(resolved?.path).toBe('/tuhoc/static/full-test/do-test/cam-19-1');
  });

  it('dictation view trước history (specific route match trước)', () => {
    const view = resolveTuhocStaticPath(['dictation', 'history', 'view', 'abc']);
    expect(view?.kind).toBe('view-result');
    const plain = resolveTuhocStaticPath(['dictation', 'history', 'abc']);
    expect(plain?.kind).toBe('history');
  });

  it('toeic full-test listening/history/[id] — star ở giữa khớp 1 segment', () => {
    const resolved = resolveTuhocStaticPath(['toeic', 'full-test', 'listening', 'history', 'id9']);
    expect(resolved?.kind).toBe('history');
    expect(resolved?.ids).toEqual(['listening', 'id9']);
  });

  it('user-state trang (search/my-account) + sai depth → null (404)', () => {
    expect(resolveTuhocStaticPath(['search'])?.userState).toBe(true);
    expect(resolveTuhocStaticPath(['my-rewards'])?.userState).toBe(true);
    expect(resolveTuhocStaticPath(['khong-ton-tai'])).toBeNull();
    expect(resolveTuhocStaticPath(['full-test', 'do-test'])).toBeNull();
  });

  it('wakiiExamSurfaceUrl — result → /result/:id, còn lại /test/:id', () => {
    expect(wakiiExamSurfaceUrl('test-result', 'p1')).toBe('/result/p1');
    expect(wakiiExamSurfaceUrl('view-result', 'p1')).toBe('/result/p1');
    expect(wakiiExamSurfaceUrl('do-test', 't9')).toBe('/test/t9');
  });
});

// ─── 4. Player route page ────────────────────────────────────────────────────

describe('tuhoc player route — /tuhoc/static/full-test/do-test/[id]', () => {
  const segments = ['full-test', 'do-test', 'cam-19-1'];
  const resolved = resolveTuhocStaticPath(segments)!;

  function renderPlayer() {
    return render(
      <TuhocStaticCatchAll
        kind={resolved.kind}
        label={resolved.label}
        path={resolved.path}
        ids={resolved.ids}
        userState={false}
        relatedKinds={[
          { label: 'Điểm & Answer key', href: '/tuhoc/static/full-test/test-result/cam-19-1' },
          { label: 'Lịch sử làm bài', href: '/tuhoc/static/full-test/history/cam-19-1' },
        ]}
        seo={buildSeoMeta(
          tuhocPlayerUrlInfo(resolved.label, resolved.path),
          `${resolved.label} | tuhoc.dolenglish.vn`,
          resolved.path,
        )}
        ogImageAlt={resolved.label}
      />,
    );
  }

  it('player placeholder: tên đề + note surface wakii Exams + CTA /test/:id', () => {
    renderPlayer();
    expect(
      screen.getByRole('heading', { level: 1, name: 'IELTS Online Test — đề #cam-19-1' }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Trình làm bài đầy đủ/)).toBeInTheDocument();
    const cta = screen.getByText('Mở trình làm bài — đề #cam-19-1');
    expect(cta).toHaveAttribute('href', '/test/cam-19-1');
  });

  it('link chéo kind (navbar doltech) + robots noindex,nofollow', () => {
    renderPlayer();
    expect(
      screen.getByRole('link', { name: 'Điểm & Answer key' }),
    ).toHaveAttribute('href', '/tuhoc/static/full-test/test-result/cam-19-1');
    expect(document.querySelector('meta[name="robots"]')).toHaveAttribute(
      'content',
      'noindex,nofollow',
    );
  });
});
