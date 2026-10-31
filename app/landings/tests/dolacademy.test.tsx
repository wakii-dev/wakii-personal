// tests/dolacademy.test.tsx — contract tests site dolacademy (pattern
// tests/grammar.test.tsx): render trang chủ (hero + 11 môn + HSA + k10 + tin
// tức), trang giới thiệu, K12 player route (/dolacademy/static/k12/math/
// test-result/[id] → template "112 trang lõi" + noindex + CTA surface wakii
// Exams), route table (map 11 môn × k12/g12 × 4 kind + k10 + hsa thay toàn bộ
// cây pages/static/** doltech) + SEO. Data MOCK CỤC BỘ lib/dolacademy-lib.ts —
// shape mirror libs/modules/lib/k12/constants.ts doltech.
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import {
  DOLACADEMY_EXAM_ROUTE_COUNT,
  DOLACADEMY_HSA_SCHOOLS,
  DOLACADEMY_SUBJECT_CARDS,
  DOLACADEMY_SUBJECT_CARDS as SUBJECT_CARDS,
  K12SubjectEnum,
  K12SubjectIdBySlug,
  K12SubjectLabelById,
  dolacademyHomeUrlInfo,
  dolacademyPlayerUrlInfo,
  resolveDolacademyStaticPath,
  wakiiExamSurfaceUrl,
} from '../lib/dolacademy-lib';
import { buildSeoMeta } from '../lib/seo';
import DolacademyIndexPage from '../pages/dolacademy/index';
import DolacademyGioiThieuPage from '../pages/dolacademy/gioi-thieu';
import DolacademyStaticCatchAll from '../pages/dolacademy/static/[...testPath]';

afterEach(() => {
  cleanup();
});

const urlInfo = dolacademyHomeUrlInfo();

function renderHome() {
  return render(
    <DolacademyIndexPage
      seoTitle={urlInfo.seo?.dol?.title ?? ''}
      seoDescription={urlInfo.seo?.dol?.description ?? ''}
      seo={buildSeoMeta(urlInfo, 'DOL Academy', '/dolacademy')}
      ogImageAlt="DOL Academy"
    />,
  );
}

// ─── 1. Trang chủ ────────────────────────────────────────────────────────────

describe('dolacademy home — hero + 11 môn + HSA + k10 (LAND_TONG_K12 parity)', () => {
  it('hero title + CTA vào phòng thi', () => {
    renderHome();
    const h1 = screen.getByRole('heading', { level: 1 });
    expect(h1.textContent).toContain('DOL Academy');
    expect(screen.getByText('Vào phòng thi ngay')).toBeInTheDocument();
  });

  it('lưới 11 môn (K12AllExamTestSubjectTemplateMapping) — slug + label 1:1 doltech', () => {
    renderHome();
    expect(SUBJECT_CARDS).toHaveLength(11);
    for (const subject of DOLACADEMY_SUBJECT_CARDS) {
      expect(screen.getAllByText(subject.label).length).toBeGreaterThan(0);
    }
    expect(screen.getByText('Đề thi K12 - G12 theo môn')).toBeInTheDocument();
  });

  it('khối HSA 3 trường (HUST/VNU-HCM/VNU-HN) + k10', () => {
    renderHome();
    // nav + section h2 trùng text → getAllByText
    expect(screen.getAllByText('Thi đánh giá năng lực HSA').length).toBeGreaterThanOrEqual(2);
    for (const school of DOLACADEMY_HSA_SCHOOLS) {
      expect(screen.getByText(school.label)).toBeInTheDocument();
    }
    expect(screen.getAllByText('Thi lớp 10').length).toBeGreaterThanOrEqual(2);
  });

  it('layout header nav + footer (LandingLayoutDefaultK12 + SharedFooterV2 parity)', () => {
    renderHome();
    // nav-only item 'Đề thi K12 - G12'
    expect(screen.getByText('Đề thi K12 - G12')).toBeInTheDocument();
    expect(screen.getByText('DOL ECOSYSTEM')).toBeInTheDocument();
    expect(screen.getByText('ĐỀ THI THEO MÔN')).toBeInTheDocument();
  });
});

// ─── 2. Trang tĩnh ───────────────────────────────────────────────────────────

describe('dolacademy static pages — gioi-thieu', () => {
  it('h1 About dolacademy.vn + section kho đề theo môn', () => {
    render(
      <DolacademyGioiThieuPage
        seo={buildSeoMeta(
          {
            canonical: '/dolacademy/gioi-thieu',
            seo: { dol: { title: 'About | dolacademy.vn' } },
          },
          'About | dolacademy.vn',
          '/dolacademy/gioi-thieu',
        )}
        ogImageAlt="About"
      />,
    );
    expect(screen.getByRole('heading', { level: 1, name: 'About dolacademy.vn' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 3, name: 'Kho đề thi theo môn' })).toBeInTheDocument();
    expect(screen.getAllByText('dolacademy.vn').length).toBeGreaterThan(0);
  });
});

// ─── 3. Route table static/** ("112 trang lõi" — template + data map) ────────

describe('dolacademy route table — resolveDolacademyStaticPath', () => {
  it('đủ 11 môn theo K12SubjectEnum + label tiếng Việt 1:1 doltech', () => {
    expect(K12SubjectIdBySlug['math']).toBe(K12SubjectEnum.MATH);
    expect(K12SubjectIdBySlug['civic-education']).toBe(K12SubjectEnum.CIVIC_EDUCATION);
    expect(K12SubjectLabelById[K12SubjectEnum.MATH]).toBe('Toán');
    expect(K12SubjectLabelById[K12SubjectEnum.CIVIC_EDUCATION]).toBe('GD Kinh Tế - Pháp Luật');
    expect(K12SubjectLabelById[K12SubjectEnum.AGRICULTURAL_TECHNOLOGY]).toBe('Nông Nghiệp');
  });

  it('k12/g12 [subject]/[kind]/[id] → grade + subject + kind đúng', () => {
    const resolved = resolveDolacademyStaticPath(['k12', 'math', 'test-result', 'p123']);
    expect(resolved?.kind).toBe('test-result');
    expect(resolved?.grade).toBe('k12');
    expect(resolved?.subject).toBe(K12SubjectEnum.MATH);
    expect(resolved?.ids).toEqual(['p123']);
    expect(resolved?.path).toBe('/dolacademy/static/k12/math/test-result/p123');

    const g12 = resolveDolacademyStaticPath(['g12', 'english', 'do-test', 't9']);
    expect(g12?.grade).toBe('g12');
    expect(g12?.kind).toBe('do-test');
  });

  it('k10 (không môn) + hsa full + hsa practice 2 id [examTestId]/[id]', () => {
    expect(resolveDolacademyStaticPath(['k10', 'test-result', 'p1'])?.grade).toBe('k10');
    expect(resolveDolacademyStaticPath(['hsa', 'full', 'test-history', 'p2'])?.kind).toBe(
      'test-history',
    );
    const practice = resolveDolacademyStaticPath(['hsa', 'practice', 'view-solution', 'e1', 'p3']);
    expect(practice?.kind).toBe('view-solution');
    expect(practice?.ids).toEqual(['e1', 'p3']);
  });

  it('user-state trang + môn không tồn tại + sai kind → null (404)', () => {
    expect(resolveDolacademyStaticPath(['search'])?.userState).toBe(true);
    expect(resolveDolacademyStaticPath(['k12', 'lịch-sử', 'do-test', 'x'])).toBeNull();
    expect(resolveDolacademyStaticPath(['k12', 'math', 'xem-lai', 'x'])).toBeNull();
    expect(resolveDolacademyStaticPath(['hsa', 'practice', 'do-test', 'e1'])).toBeNull();
  });

  it('đủ route đề thi port bằng template: k12+g12 (11 môn × 4 kind) + k10 (4) + hsa (14)', () => {
    // 11×4×2 = 88 + k10 4 + hsa (4 full + 4 practice-single + 6 practice) = 106
    expect(DOLACADEMY_EXAM_ROUTE_COUNT).toBe(88 + 4 + 14);
  });

  it('wakiiExamSurfaceUrl — test-result → /result/:id, do-test → /test/:id', () => {
    expect(wakiiExamSurfaceUrl('test-result', 'p1')).toBe('/result/p1');
    expect(wakiiExamSurfaceUrl('do-test', 't9')).toBe('/test/t9');
  });
});

// ─── 4. K12 player route page ────────────────────────────────────────────────

describe('dolacademy player route — /dolacademy/static/k12/math/test-result/[id]', () => {
  const segments = ['k12', 'math', 'test-result', 'p123'];
  const resolved = resolveDolacademyStaticPath(segments)!;

  function renderPlayer() {
    return render(
      <DolacademyStaticCatchAll
        kind={resolved.kind}
        grade={resolved.grade}
        subject={resolved.subject}
        path={resolved.path}
        ids={resolved.ids}
        userState={false}
        relatedKinds={[
          {
            label: 'Giải thích và Hướng dẫn',
            href: '/dolacademy/static/k12/math/test-explanation/p123',
          },
        ]}
        seo={buildSeoMeta(
          dolacademyPlayerUrlInfo('Điểm & Answer key', resolved.path),
          'Điểm & Answer key | dolacademy.vn',
          resolved.path,
        )}
        ogImageAlt="Điểm & Answer key"
      />,
    );
  }

  it('template 112 trang lõi: badge grade + kind title + tên đề theo môn', () => {
    renderPlayer();
    expect(screen.getByText('K12')).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 1, name: 'Điểm & Answer key' }),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Đề thi K12 Toán — đề #p123'),
    ).toBeInTheDocument();
  });

  it('CTA trỏ surface wakii Exams /result/:id + link chéo kind + robots noindex', () => {
    renderPlayer();
    expect(screen.getByText('Xem kết quả trên wakii Exams')).toHaveAttribute(
      'href',
      '/result/p123',
    );
    expect(
      screen.getByRole('link', { name: 'Giải thích và Hướng dẫn' }),
    ).toHaveAttribute('href', '/dolacademy/static/k12/math/test-explanation/p123');
    expect(document.querySelector('meta[name="robots"]')).toHaveAttribute(
      'content',
      'noindex,nofollow',
    );
  });
});
