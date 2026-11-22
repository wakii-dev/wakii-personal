// lib/dolacademy-lib.ts — data + helpers cho site dolacademy (port 1:1 doltech
// apps/landing-dolacademy: branding, nội dung trang tĩnh, BẢNG ROUTE K12 portal
// — "112 trang lõi" pages/static/** port bằng 1 template +
// route map dưới đây thay vì copy từng file literal: doltech copy cùng 1 page
// cho từng môn (k12/g12 × 11 môn × 3 kind) chỉ khác K12OtherCoursesEnum +
// k12LandingRoutingUrls). Shape dữ liệu mirror libs/modules/lib/k12/constants.ts
// + core/lib/routing/k12/k12-routing.config.ts doltech.
import type { UrlInfo } from './models';
import type { SeoMetaModel } from './seo';

/** getStaticProps không serialize được key undefined (ogImage/ogDescription/
 *  robots có thể vắng theo urlInfo) — round-trip JSON để drop key undefined.
 *  lib/seo.ts là file có sẵn (KHÔNG sửa) nên helper nằm ở đây. */
export function normalizeDolacademyStaticSeo(seo: SeoMetaModel): SeoMetaModel {
  return JSON.parse(JSON.stringify(seo)) as SeoMetaModel;
}

// ─── Site identity ───────────────────────────────────────────────────────────

export const DOLACADEMY_SITE = {
  brand: 'DOL Academy',
  domain: 'dolacademy.vn',
  logoHighlight: 'DOL',
  logoSuffix: 'Academy',
  homeTitle: 'DOL Academy | dolacademy.vn',
  homeDescription:
    'Nền tảng luyện thi THPT Chuyên cấp của DOL Academy: đề thi K12/G12 theo môn, thi đánh giá năng lực HSA (HUST, ĐHQG-HN, ĐHQG-HCM), thi lớp 10 — giao diện thi máy thật, lịch sử làm bài và giải thích chi tiết.',
} as const;

/** Base URL trình làm bài thật của wakii (shell /test/:id, /result/:userTestId).
 *  Override qua env khi landings chạy domain khác. */
export const WAKII_EXAMS_BASE = process.env.WAKII_EXAMS_BASE?.trim() || '/test';
export const WAKII_RESULT_BASE = process.env.WAKII_RESULT_BASE?.trim() || '/result';

/** Map kind player → surface wakii (gap: 2 app khác domain — nối bằng env). */
export function wakiiExamSurfaceUrl(kind: string, id: string): string {
  if (kind === 'test-result') {
    return `${WAKII_RESULT_BASE}/${id}`;
  }
  return `${WAKII_EXAMS_BASE}/${id}`;
}

// ─── Môn THPT (K12OtherCoursesEnum + K12RoutingTemplateMapping doltech) ──────

export const K12SubjectEnum = {
  ENGLISH: 'ENGLISH',
  MATH: 'MATH',
  PHYSICS: 'PHYSICS',
  CHEMISTRY: 'CHEMISTRY',
  BIOLOGY: 'BIOLOGY',
  GEOGRAPHY: 'GEOGRAPHY',
  HISTORY: 'HISTORY',
  INFORMATICS: 'INFORMATICS',
  AGRICULTURAL_TECHNOLOGY: 'AGRICULTURAL_TECHNOLOGY',
  INDUSTRIAL_TECHNOLOGY: 'INDUSTRIAL_TECHNOLOGY',
  CIVIC_EDUCATION: 'CIVIC_EDUCATION',
} as const;

export type K12SubjectId = (typeof K12SubjectEnum)[keyof typeof K12SubjectEnum];

/** slug URL ↔ subjectId (K12RoutingTemplateMapping — 1:1 doltech). */
export const K12SubjectSlugBySubjectId: Record<K12SubjectId, string> = {
  [K12SubjectEnum.ENGLISH]: 'english',
  [K12SubjectEnum.MATH]: 'math',
  [K12SubjectEnum.PHYSICS]: 'physics',
  [K12SubjectEnum.CHEMISTRY]: 'chemistry',
  [K12SubjectEnum.BIOLOGY]: 'biology',
  [K12SubjectEnum.GEOGRAPHY]: 'geography',
  [K12SubjectEnum.HISTORY]: 'history',
  [K12SubjectEnum.INFORMATICS]: 'informatics',
  [K12SubjectEnum.AGRICULTURAL_TECHNOLOGY]: 'agricultural-technology',
  [K12SubjectEnum.INDUSTRIAL_TECHNOLOGY]: 'industrial-technology',
  [K12SubjectEnum.CIVIC_EDUCATION]: 'civic-education',
};

export const K12SubjectIdBySlug: Record<string, K12SubjectId> = Object.fromEntries(
  Object.entries(K12SubjectSlugBySubjectId).map(([subjectId, slug]) => [slug, subjectId as K12SubjectId]),
);

/** Tên môn hiển thị (K12AllExamTestSubjectTemplateMapping — 1:1 doltech). */
export const K12SubjectLabelById: Record<K12SubjectId, string> = {
  [K12SubjectEnum.ENGLISH]: 'Anh',
  [K12SubjectEnum.MATH]: 'Toán',
  [K12SubjectEnum.PHYSICS]: 'Vật Lý',
  [K12SubjectEnum.CHEMISTRY]: 'Hoá',
  [K12SubjectEnum.BIOLOGY]: 'Sinh',
  [K12SubjectEnum.GEOGRAPHY]: 'Địa Lý',
  [K12SubjectEnum.HISTORY]: 'Lịch Sử',
  [K12SubjectEnum.INFORMATICS]: 'Tin',
  [K12SubjectEnum.AGRICULTURAL_TECHNOLOGY]: 'Nông Nghiệp',
  [K12SubjectEnum.INDUSTRIAL_TECHNOLOGY]: 'Công Nghiệp',
  [K12SubjectEnum.CIVIC_EDUCATION]: 'GD Kinh Tế - Pháp Luật',
};

export const K12_SUBJECT_SLUGS = Object.values(K12SubjectSlugBySubjectId) as string[];

// ─── Grades + kinds (k12LandingRoutingUrls + cây pages/static dolacademy) ────

export const DolacademyGradeEnum = {
  K12: 'k12',
  G12: 'g12',
  K10: 'k10',
  HSA: 'hsa',
} as const;

export type DolacademyGrade = (typeof DolacademyGradeEnum)[keyof typeof DolacademyGradeEnum];

export const DolacademyKindEnum = {
  DO_TEST: 'do-test',
  TEST_RESULT: 'test-result',
  TEST_EXPLANATION: 'test-explanation',
  TEST_HISTORY: 'test-history',
  VIEW_SOLUTION: 'view-solution',
  VIEW_TEST_BLOG: 'view-test-blog',
} as const;

export type DolacademyKind = (typeof DolacademyKindEnum)[keyof typeof DolacademyKindEnum];

/** NavbarExamTestResult/NavbarAcademyHistory titles — 1:1 doltech. */
export const DOLACADEMY_KIND_LABEL: Record<DolacademyKind, string> = {
  [DolacademyKindEnum.DO_TEST]: 'Vào bài thi',
  [DolacademyKindEnum.TEST_RESULT]: 'Điểm & Answer key',
  [DolacademyKindEnum.TEST_EXPLANATION]: 'Giải thích và Hướng dẫn',
  [DolacademyKindEnum.TEST_HISTORY]: 'Lịch sử làm bài',
  [DolacademyKindEnum.VIEW_SOLUTION]: 'Đáp án & Lời giải',
  [DolacademyKindEnum.VIEW_TEST_BLOG]: 'Đề thi & Đáp án',
};

export interface DolacademyStaticRoute {
  segments: string[];
  kind: DolacademyKind;
  grade: DolacademyGrade;
  /** Subject segment index trong segments ([] nếu không có). */
  subjectAt?: number;
  /** Trang user-state (search/my-*). */
  userState?: boolean;
}

/** Bảng route static — thay thế cho ~86 file literal pages/static/** doltech.
 *  k12/g12: /static/[grade]/[subject]/[kind]/[id] (11 môn × 3 kind × 2 grade).
 *  k10: /static/k10/[kind]/[id]. hsa: full + practice-single × 3 kind +
 *  practice/do-test|view-solution|view-test-blog|[examTestId]/[id]. */
export const DOLACADEMY_STATIC_ROUTES: DolacademyStaticRoute[] = [
  // K12 — đề theo môn (K12_ALL_DO_TEST/K12_ALL_VIEW_SOLUTION/K12_ALL_VIEW_TEST_QUESTION)
  ...K12_SUBJECT_SLUGS.flatMap((subject) => [
    { segments: ['k12', subject, 'do-test', '*'], kind: DolacademyKindEnum.DO_TEST, grade: DolacademyGradeEnum.K12, subjectAt: 1 },
    { segments: ['k12', subject, 'test-result', '*'], kind: DolacademyKindEnum.TEST_RESULT, grade: DolacademyGradeEnum.K12, subjectAt: 1 },
    { segments: ['k12', subject, 'test-explanation', '*'], kind: DolacademyKindEnum.TEST_EXPLANATION, grade: DolacademyGradeEnum.K12, subjectAt: 1 },
    { segments: ['k12', subject, 'test-history', '*'], kind: DolacademyKindEnum.TEST_HISTORY, grade: DolacademyGradeEnum.K12, subjectAt: 1 },
  ] as DolacademyStaticRoute[]),
  // G12 — cùng shape k12 (G12_DO_TEST doltech)
  ...K12_SUBJECT_SLUGS.flatMap((subject) => [
    { segments: ['g12', subject, 'do-test', '*'], kind: DolacademyKindEnum.DO_TEST, grade: DolacademyGradeEnum.G12, subjectAt: 1 },
    { segments: ['g12', subject, 'test-result', '*'], kind: DolacademyKindEnum.TEST_RESULT, grade: DolacademyGradeEnum.G12, subjectAt: 1 },
    { segments: ['g12', subject, 'test-explanation', '*'], kind: DolacademyKindEnum.TEST_EXPLANATION, grade: DolacademyGradeEnum.G12, subjectAt: 1 },
    { segments: ['g12', subject, 'test-history', '*'], kind: DolacademyKindEnum.TEST_HISTORY, grade: DolacademyGradeEnum.G12, subjectAt: 1 },
  ] as DolacademyStaticRoute[]),
  // K10 — không segment môn
  { segments: ['k10', 'do-test', '*'], kind: DolacademyKindEnum.DO_TEST, grade: DolacademyGradeEnum.K10 },
  { segments: ['k10', 'test-result', '*'], kind: DolacademyKindEnum.TEST_RESULT, grade: DolacademyGradeEnum.K10 },
  { segments: ['k10', 'test-explanation', '*'], kind: DolacademyKindEnum.TEST_EXPLANATION, grade: DolacademyGradeEnum.K10 },
  { segments: ['k10', 'test-history', '*'], kind: DolacademyKindEnum.TEST_HISTORY, grade: DolacademyGradeEnum.K10 },
  // HSA full test
  { segments: ['hsa', 'full', 'do-test', '*'], kind: DolacademyKindEnum.DO_TEST, grade: DolacademyGradeEnum.HSA },
  { segments: ['hsa', 'full', 'test-result', '*'], kind: DolacademyKindEnum.TEST_RESULT, grade: DolacademyGradeEnum.HSA },
  { segments: ['hsa', 'full', 'test-explanation', '*'], kind: DolacademyKindEnum.TEST_EXPLANATION, grade: DolacademyGradeEnum.HSA },
  { segments: ['hsa', 'full', 'test-history', '*'], kind: DolacademyKindEnum.TEST_HISTORY, grade: DolacademyGradeEnum.HSA },
  // HSA practice (single)
  { segments: ['hsa', 'practice-single', 'do-test', '*'], kind: DolacademyKindEnum.DO_TEST, grade: DolacademyGradeEnum.HSA },
  { segments: ['hsa', 'practice-single', 'test-result', '*'], kind: DolacademyKindEnum.TEST_RESULT, grade: DolacademyGradeEnum.HSA },
  { segments: ['hsa', 'practice-single', 'test-explanation', '*'], kind: DolacademyKindEnum.TEST_EXPLANATION, grade: DolacademyGradeEnum.HSA },
  { segments: ['hsa', 'practice-single', 'test-history', '*'], kind: DolacademyKindEnum.TEST_HISTORY, grade: DolacademyGradeEnum.HSA },
  // HSA practice nhóm đề (đủ [examTestId]/[id])
  { segments: ['hsa', 'practice', 'do-test', '*', '*'], kind: DolacademyKindEnum.DO_TEST, grade: DolacademyGradeEnum.HSA },
  { segments: ['hsa', 'practice', 'test-result', '*'], kind: DolacademyKindEnum.TEST_RESULT, grade: DolacademyGradeEnum.HSA },
  { segments: ['hsa', 'practice', 'test-explanation', '*'], kind: DolacademyKindEnum.TEST_EXPLANATION, grade: DolacademyGradeEnum.HSA },
  { segments: ['hsa', 'practice', 'test-history', '*', '*'], kind: DolacademyKindEnum.TEST_HISTORY, grade: DolacademyGradeEnum.HSA },
  { segments: ['hsa', 'practice', 'view-solution', '*', '*'], kind: DolacademyKindEnum.VIEW_SOLUTION, grade: DolacademyGradeEnum.HSA },
  { segments: ['hsa', 'practice', 'view-test-blog', '*', '*'], kind: DolacademyKindEnum.VIEW_TEST_BLOG, grade: DolacademyGradeEnum.HSA },
  // Trang user-state (noindex)
  { segments: ['my-account'], kind: DolacademyKindEnum.DO_TEST, grade: DolacademyGradeEnum.K12, userState: true },
  { segments: ['my-profile'], kind: DolacademyKindEnum.DO_TEST, grade: DolacademyGradeEnum.K12, userState: true },
  { segments: ['my-rewards'], kind: DolacademyKindEnum.DO_TEST, grade: DolacademyGradeEnum.K12, userState: true },
  { segments: ['search'], kind: DolacademyKindEnum.DO_TEST, grade: DolacademyGradeEnum.K12, userState: true },
  { segments: ['test'], kind: DolacademyKindEnum.DO_TEST, grade: DolacademyGradeEnum.K12, userState: true },
];

export interface ResolvedDolacademyStaticRoute extends DolacademyStaticRoute {
  path: string;
  /** Segment động '*' — id đề / progressId / [examTestId, id]. */
  ids: string[];
  subject?: K12SubjectId;
}

/** resolveDolacademyStaticPath — '*' khớp đúng 1 segment; depth cố định. */
export function resolveDolacademyStaticPath(segments: string[]): ResolvedDolacademyStaticRoute | null {
  for (const route of DOLACADEMY_STATIC_ROUTES) {
    if (route.segments.length !== segments.length) continue;
    const ids: string[] = [];
    let matched = true;
    for (let i = 0; i < route.segments.length; i += 1) {
      const pattern = route.segments[i];
      if (pattern === '*') {
        ids.push(segments[i]);
        continue;
      }
      if (pattern !== segments[i]) {
        matched = false;
        break;
      }
    }
    if (!matched) continue;
    const subject =
      route.subjectAt !== undefined ? K12SubjectIdBySlug[segments[route.subjectAt]] : undefined;
    return { ...route, path: `/dolacademy/static/${segments.join('/')}`, ids, subject };
  }
  return null;
}

/** Số route đề thi port bằng template (k12+g12 × 11 môn × 4 kind + k10 + hsa). */
export const DOLACADEMY_EXAM_ROUTE_COUNT = DOLACADEMY_STATIC_ROUTES.filter(
  (route) => !route.userState,
).length;

// ─── Home landing data (K12AllSubjectsLanding + home-news mapping shapes) ────

export interface DolacademySubjectCard {
  slug: string;
  label: string;
  /** Số đề trong kho (fixture — CMS pageMeta khi nối service). */
  noOfTests: number;
}

export const DOLACADEMY_SUBJECT_CARDS: DolacademySubjectCard[] = K12_SUBJECT_SLUGS.map((slug) => ({
  slug,
  label: K12SubjectLabelById[K12SubjectIdBySlug[slug]],
  noOfTests: slug === 'math' || slug === 'english' ? 48 : 24,
}));

/** HSA — 3 trường (LAND_HSA_FULL_TEST_HUST/VNUHN/VNUHCM). */
export const DOLACADEMY_HSA_SCHOOLS = [
  { key: 'HUST', label: 'ĐH Bách Khoa Hà Nội', url: '/dolacademy/static/hsa/full/do-test/demo' },
  { key: 'VNU-HCM', label: 'ĐHQG TP.HCM', url: '/dolacademy/static/hsa/full/do-test/demo' },
  { key: 'VNU-HN', label: 'ĐHQG Hà Nội', url: '/dolacademy/static/hsa/full/do-test/demo' },
] as const;

export interface DolacademyHomeNewsItem {
  title: string;
  createdAt: string;
  url: string;
}

export const DOLACADEMY_HOME_NEWS: DolacademyHomeNewsItem[] = [
  {
    title: 'Lộ trình ôn thi đánh giá năng lực HSA từ gốc cho học sinh lớp 11',
    createdAt: '2026-10-21T00:00:00.000Z',
    url: '/dolacademy/static/search',
  },
  {
    title: 'Cấu trúc đề thi THPT môn Toán và cách phân bổ thời gian làm bài',
    createdAt: '2026-10-14T00:00:00.000Z',
    url: '/dolacademy/static/search',
  },
  {
    title: 'Kinh nghiệm luyện đề môn Vật Lý theo chuyên đề giúp tăng 2 điểm',
    createdAt: '2026-10-06T00:00:00.000Z',
    url: '/dolacademy/static/search',
  },
];

// ─── Nội dung trang tĩnh (OneColumnStaticPage) ───────────────────────────────

export interface OneColumnBlock {
  type: 'h1' | 'h2' | 'h3' | 'paragraph';
  html: string;
}

/** pages/gioi-thieu.tsx dolacademy — port nguyên thư (dolacademy.vn). */
export const DOLACADEMY_GIOI_THIEU_BLOCKS: OneColumnBlock[] = [
  { type: 'h1', html: 'About dolacademy.vn' },
  {
    type: 'paragraph',
    html: 'Website [dolacademy.vn](https://dolacademy.vn/) là nền tảng luyện thi Chuyên cấp - THPT miễn phí do DOL IELTS Đình Lực xây dựng, dành cho học sinh K12, G12, thi lớp 10 và thi đánh giá năng lực HSA. Các đề thi được biên soạn theo cấu trúc đề thi thật, giao diện thi máy và lịch sử làm bài được lưu lại. Ghé thăm [dolacademy.vn](https://dolacademy.vn/) mỗi ngày để cập nhật những đề thi và kiến thức mới nhất.',
  },
  { type: 'h2', html: 'Chúng tôi là ai?' },
  {
    type: 'paragraph',
    html: '[dolacademy.vn](https://dolacademy.vn/) ra đời với hy vọng trở thành bạn đồng hành cùng học sinh Việt Nam trên hành trình chinh phục các kỳ thi chuyển cấp và tốt nghiệp THPT.',
  },
  { type: 'h2', html: 'Bạn tìm được gì ở dolacademy.vn?' },
  { type: 'h3', html: 'Kho đề thi theo môn' },
  {
    type: 'paragraph',
    html: 'Đề thi K12/G12 theo 11 môn: Anh, Toán, Vật Lý, Hoá, Sinh, Địa Lý, Lịch Sử, Tin, Nông Nghiệp, Công Nghiệp và GD Kinh Tế - Pháp Luật, kèm answer key và giải thích chi tiết sau mỗi lần làm bài.',
  },
  { type: 'h3', html: 'Thi đánh giá năng lực HSA' },
  {
    type: 'paragraph',
    html: 'Đề luyện thi HSA theo mẫu của 3 trường: ĐH Bách Khoa Hà Nội, ĐHQG TP.HCM và ĐHQG Hà Nội — cả full test và luyện tập theo từng phần.',
  },
  { type: 'h3', html: 'Lịch sử làm bài & xếp hạng' },
  {
    type: 'paragraph',
    html: 'Mỗi lần làm bài được lưu lại với thống kê đúng/sai/bỏ qua, thời gian làm bài và xếp hạng so với các thí sinh khác.',
  },
  { type: 'h2', html: 'Sứ mệnh của dolacademy.vn' },
  {
    type: 'paragraph',
    html: 'Chúng tôi mong muốn trở thành hệ sinh thái luyện thi Chuyên cấp dành cho người Việt, giúp học sinh Tư duy hơn, Thông minh hơn và Hiệu quả hơn trên hành trình thi cử.',
  },
];

export const DOLACADEMY_CHINH_SACH_BAO_MAT_BLOCKS: OneColumnBlock[] = [
  { type: 'h1', html: 'Chính sách bảo mật' },
  { type: 'h2', html: 'Chúng tôi là ai?' },
  {
    type: 'paragraph',
    html: '[dolacademy.vn](https://dolacademy.vn/) là nền tảng luyện thi Chuyên cấp - THPT của DOL IELTS Đình Lực.',
  },
  { type: 'h2', html: 'Các loại dữ liệu thu thập' },
  { type: 'h3', html: 'Bình luận' },
  {
    type: 'paragraph',
    html: 'Khi khách truy cập để lại nhận xét trên trang web, chúng tôi thu thập dữ liệu được hiển thị trong biểu mẫu nhận xét, cũng như địa chỉ IP của khách truy cập và chuỗi tác nhân người dùng trình duyệt để giúp phát hiện spam.',
  },
  { type: 'h2', html: 'Chúng tôi lưu giữ dữ liệu của bạn trong bao lâu' },
  {
    type: 'paragraph',
    html: 'Nếu bạn để lại nhận xét, nhận xét và siêu dữ liệu của nó sẽ được giữ lại vô thời hạn. Tất cả người dùng có thể xem, chỉnh sửa hoặc xóa thông tin cá nhân của họ bất kỳ lúc nào.',
  },
  { type: 'h2', html: 'Bạn có quyền gì đối với dữ liệu của mình' },
  {
    type: 'paragraph',
    html: 'Bạn có thể yêu cầu nhận tệp đã xuất của dữ liệu cá nhân mà chúng tôi lưu giữ về bạn, hoặc yêu cầu chúng tôi xóa mọi dữ liệu cá nhân mà chúng tôi giữ về bạn.',
  },
  { type: 'h2', html: 'Nơi chúng tôi gửi dữ liệu của bạn' },
  {
    type: 'paragraph',
    html: 'Nhận xét của khách truy cập có thể được kiểm tra thông qua dịch vụ phát hiện spam tự động.',
  },
];

export const DOLACADEMY_DIEU_KHOAN_BLOCKS: OneColumnBlock[] = [
  { type: 'h1', html: 'Điều khoản sử dụng' },
  {
    type: 'paragraph',
    html: 'Vui lòng đọc kỹ các điều khoản và điều kiện này trước khi sử dụng Dịch vụ của Chúng tôi tại dolacademy.vn.',
  },
  { type: 'h2', html: 'Giải thích và Định nghĩa' },
  {
    type: 'paragraph',
    html: 'Những từ có chữ cái đầu tiên được viết hoa có nghĩa được xác định trong các điều kiện sau. Công ty đề cập đến DOL IELTS Đình Lực; Dịch vụ đề cập đến Website; Quốc gia đề cập đến Việt Nam.',
  },
  { type: 'h2', html: 'Sử dụng dịch vụ' },
  {
    type: 'paragraph',
    html: 'Người dùng chịu trách nhiệm hoàn toàn về việc sử dụng thông tin trên website này và dolacademy.vn không chịu trách nhiệm cho bất kỳ thiệt hại trực tiếp, gián tiếp nào phát sinh từ việc sử dụng thông tin mà chúng tôi chia sẻ.',
  },
  { type: 'h2', html: 'Bản quyền và sở hữu trí tuệ' },
  {
    type: 'paragraph',
    html: 'Toàn bộ nội dung đề thi, bài làm trên dolacademy.vn là tài sản của DOL IELTS Đình Lực. Không sao chép, tái sử dụng dưới mọi hình thức khi chưa có sự đồng ý bằng văn bản.',
  },
  { type: 'h2', html: 'Liên kết đến các website khác' },
  {
    type: 'paragraph',
    html: 'Website có thể chứa các đường dẫn liên kết đến các website khác không thuộc quyền quản lý của chúng tôi. Việc này không mang ngụ ý khuyến khích người dùng sử dụng sản phẩm, dịch vụ được thể hiện trong đó.',
  },
];

export const DOLACADEMY_LIEN_HE = {
  title: 'Thông tin liên hệ',
  intro:
    'Để được hỗ trợ làm bài thi thử miễn phí hoặc Tư vấn lộ trình luyện thi tại DOL Academy, bạn có thể liên hệ trực tiếp qua Hotline, Email, Inbox hoặc đến trực tiếp Trung tâm theo địa chỉ bên dưới:',
  contacts: [
    { label: 'Hotline', value: '1800 96 96 39', href: 'tel:+1800969639' },
    {
      label: 'Email',
      value: 'studentassistant@dolenglish.vn',
      href: 'mailto:studentassistant@dolenglish.vn',
    },
    {
      label: 'Messenger',
      value: 'https://m.me/dolenglish.ieltsdinhluc',
      href: 'https://m.me/dolenglish.ieltsdinhluc',
    },
  ],
  formLabels: { name: 'Họ và tên*', email: 'Email*', phone: 'Số điện thoại*', message: 'Nội dung' },
} as const;

// ─── urlInfo builders (SEO fixture — shape UrlInfo mirror content-svc) ───────

export function dolacademyHomeUrlInfo(): UrlInfo {
  return {
    metadata: {},
    canonical: '/dolacademy',
    seo: {
      dol: {
        title: DOLACADEMY_SITE.homeTitle,
        description: DOLACADEMY_SITE.homeDescription,
      },
      social: {
        title: DOLACADEMY_SITE.homeTitle,
        description: DOLACADEMY_SITE.homeDescription,
      },
      google: {
        noIndex: false,
        schemaHtml:
          '<script type="application/ld+json">{"@context":"https://schema.org","@type":"WebSite","name":"DOL Academy - dolacademy.vn","url":"https://dolacademy.vn/"}</script>',
      },
    },
  };
}

export function dolacademyStaticPageUrlInfo(path: string, title: string, description?: string): UrlInfo {
  // description mặc định = title (getStaticProps không serialize được undefined).
  const desc = description ?? title;
  return {
    metadata: {},
    canonical: path,
    seo: {
      dol: { title, description: desc },
      social: { title, description: desc },
      google: { noIndex: false },
    },
  };
}

/** Trang player/user-state — doltech NextSeo noindex nofollow (mọi trang
 *  static/** K12 đều `NextSeo noindex nofollow` như pages/static/k12/math). */
export function dolacademyPlayerUrlInfo(label: string, path: string): UrlInfo {
  const title = `${label} | ${DOLACADEMY_SITE.domain}`;
  return {
    metadata: {},
    canonical: path,
    seo: {
      dol: { title, description: title },
      social: { title, description: title },
      google: { noIndex: true, noFollow: true },
    },
  };
}
