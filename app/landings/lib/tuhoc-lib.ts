// lib/tuhoc-lib.ts — data + helpers cho site tuhoc (port 1:1 doltech
// apps/landing-tuhoc: branding, nội dung trang tĩnh OneColumnStaticPage, bảng
// route static/** test player, home landing data). Data NGÀY 1 là MOCK CỤC BỘ
// shape mirror API doltech (home-news.mapping.json + home-online-test-book
// .mapping.json + getIeltsLandingApi) — khi nối content-svc/page-management chỉ
// thay phần lookup, UI giữ.
import type { UrlInfo } from './models';
import type { SeoMetaModel } from './seo';

/** getStaticProps không serialize được key undefined (ogImage/ogDescription/
 *  robots có thể vắng theo urlInfo) — round-trip JSON để drop key undefined.
 *  lib/seo.ts là file có sẵn (KHÔNG sửa) nên helper nằm ở đây. */
export function normalizeTuhocStaticSeo(seo: SeoMetaModel): SeoMetaModel {
  return JSON.parse(JSON.stringify(seo)) as SeoMetaModel;
}

// ─── Site identity (doltech SeoHead hardcode từng trang) ─────────────────────

export const TUHOC_SITE = {
  /** og:site_name + title suffix (doltech "Liên hệ - DOL IELTS Đình Lực | tuhoc.dolenglish.vn"). */
  brand: 'DOL IELTS Đình Lực',
  domain: 'tuhoc.dolenglish.vn',
  logoHighlight: 'DOL',
  logoSuffix: 'IELTS Đình Lực',
  homeTitle: 'DOL IELTS Đình Lực | tuhoc.dolenglish.vn',
  homeDescription:
    'Nền tảng học Tiếng Anh miễn phí của DOL IELTS Đình Lực: IELTS Online Test chuẩn giao diện thi máy, luyện tập theo kỹ năng, bài mẫu Writing & Speaking nhận xét chi tiết và nghe chép chính tả.',
} as const;

/** Base URL trình làm bài thật của wakii (shell /test/:id, /result/:userTestId —
 *  app/shell/src/App.tsx). Override qua env khi landings chạy domain khác. */
export const WAKII_EXAMS_BASE = process.env.WAKII_EXAMS_BASE?.trim() || '/test';
export const WAKII_RESULT_BASE = process.env.WAKII_RESULT_BASE?.trim() || '/result';

/** Map kind player → surface wakii (gap: 2 app khác domain — nối bằng env). */
export function wakiiExamSurfaceUrl(kind: string, id: string): string {
  if (kind === 'test-result' || kind === 'view-result') {
    return `${WAKII_RESULT_BASE}/${id}`;
  }
  return `${WAKII_EXAMS_BASE}/${id}`;
}

// ─── Nội dung trang tĩnh (OneColumnStaticPage — block h1/h2/h3/paragraph/link)

export interface OneColumnBlock {
  type: 'h1' | 'h2' | 'h3' | 'paragraph';
  /** Text có thể chứa marker [text](href) — renderer tách link. */
  html: string;
}

/** pages/gioi-thieu.tsx — port nguyên thư tự About (tuhoc.dolenglish.vn). */
export const TUHOC_GIOI_THIEU_BLOCKS: OneColumnBlock[] = [
  { type: 'h1', html: 'About tuhoc.dolenglish.vn' },
  {
    type: 'paragraph',
    html: 'Website [tuhoc.dolenglish.vn](https://tuhoc.dolenglish.vn/) là nền tảng học Tiếng Anh miễn phí do DOL IELTS Đình Lực - Học viện Tiếng Anh Tư Duy hàng đầu TP.HCM xây dựng. DOL cung cấp đến bạn đọc những kiến thức từ cơ bản đến chuyên sâu được biên tập biên soạn bởi đội ngũ giáo viên Top đầu được đào tạo bài bản về Linearthinking - Hệ phương pháp Tiếng Anh Tư Duy dành cho người Việt. Đồng thời, DOL còn xây dựng 1 nền tảng các công cụ hỗ trợ để các bạn luyện tập vận dụng ngay sau. Ghé thăm [tuhoc.dolenglish.vn](https://tuhoc.dolenglish.vn/) mỗi ngày để cập nhật những kiến thức mới nhất.',
  },
  { type: 'h2', html: 'Chúng tôi là ai?' },
  {
    type: 'paragraph',
    html: '[tuhoc.dolenglish.vn](https://tuhoc.dolenglish.vn/) ra đời với hy vọng trở thành bạn đồng hành cùng người Việt trên hành trình học Tiếng Anh. Chúng tôi cung cấp cho các bạn 1 phương pháp học tiếng Anh mới, Tư duy hơn, hiệu quả hơn.',
  },
  { type: 'h2', html: 'Bạn tìm được gì ở tuhoc.dolenglish.vn?' },
  { type: 'h3', html: 'Hệ phương pháp học Tiếng Anh Tư duy - Linearthinking' },
  {
    type: 'paragraph',
    html: 'Linearthinking - Hệ phương pháp học Tiếng Anh Tư duy dành cho người Việt do anh Lê Đình Lực - Founder của [tuhoc.dolenglish.vn](https://tuhoc.dolenglish.vn/) sáng tạo ra. Đây là phần nội dung độc quyền chỉ xuất hiện trên các nền tảng của DOL IELTS Đình Lực trong đó có [tuhoc.dolenglish.vn](https://tuhoc.dolenglish.vn/).',
  },
  {
    type: 'paragraph',
    html: 'Linearthinking không chỉ giúp các bạn nhanh chóng đạt điểm IELTS cao mà còn có thể áp dụng được trong môi trường học thuật, giao tiếp chuyên nghiệp cũng như khả năng tư duy Logic.',
  },
  { type: 'h3', html: 'Kho bài viết chia sẻ kiến thức giúp học Tiếng Anh Tư duy' },
  {
    type: 'paragraph',
    html: 'Hệ thống bài viết chia sẻ kiến thức học Tiếng Anh tại [tuhoc.dolenglish.vn](https://tuhoc.dolenglish.vn/) là kho bài viết khổng lồ được phân loại chi tiết theo kỹ năng và cấp độ do chính các giáo viên tại DOL IELTS Đình Lực và đội ngũ biên tập học thuật có chuyên môn dày công biên soạn.',
  },
  {
    type: 'paragraph',
    html: 'Các bài viết sẽ cung cấp cho bạn những kiến thức chính xác nhất cũng như phân tích những lỗi mà chính các bạn đang mắc phải đồng thời có giải pháp để các bạn tiến bộ nhanh hơn.',
  },
  { type: 'h3', html: 'Kho bài mẫu IELTS chuẩn, được nhận xét chi tiết' },
  {
    type: 'paragraph',
    html: 'Hệ thống bài mẫu Writing & Speaking được cập nhật theo đề thi IELTS thực tế. Không những cung cấp bài mẫu, [tuhoc.dolenglish.vn](https://tuhoc.dolenglish.vn/) còn cung cấp cho bạn 1 bản nhận xét chi tiết theo các yếu tố chấm điểm của bài mẫu đó để bạn nắm được cách cho điểm cũng như rút kinh nghiệm cho bản thân.',
  },
  { type: 'h3', html: 'Hệ thống IELTS Online Test chuẩn' },
  {
    type: 'paragraph',
    html: 'Chuyên mục IELTS Online Test của [tuhoc.dolenglish.vn](https://tuhoc.dolenglish.vn/) được thiết kế giao diện như thi máy thực tế nhưng tương tác và trải nghiệm tốt hơn. Đề bài được tổng hợp từ những đầu sách của các nhà xuất bản uy tín như Cambridge, Oxford, Macmilan,...',
  },
  { type: 'h3', html: 'Hệ thống luyện tập theo kỹ năng' },
  {
    type: 'paragraph',
    html: 'Không chỉ có Online Test, mỗi kỹ năng trong bài thi IELTS [tuhoc.dolenglish.vn](https://tuhoc.dolenglish.vn/) đều cung cấp 1 nền tảng luyện tập giúp người dùng có thể luyện tập và vận dụng hiệu quả hơn chứ không chỉ là đọc bài viết và học lý thuyết suông.',
  },
  { type: 'h3', html: 'Hệ thống luyện tập nghe chép chính tả' },
  {
    type: 'paragraph',
    html: 'Nghe chép chính tả là 1 phương pháp rất hiệu quả để cải thiện kỹ năng nghe và [tuhoc.dolenglish.vn](https://tuhoc.dolenglish.vn/) vinh dự là đơn vị đầu tiên xây dựng thành công công cụ hỗ trợ nghe chép chính tả trực tuyến. Hệ thống nghe chép chính tả của [tuhoc.dolenglish.vn](https://tuhoc.dolenglish.vn/) chính là mảnh ghép hoàn hảo cùng với Linearthinking giúp nâng tầm khả năng nghe Tiếng Anh của bạn.',
  },
  { type: 'h2', html: 'Sứ mệnh của tuhoc.dolenglish.vn' },
  {
    type: 'paragraph',
    html: 'Chúng tôi mong muốn trở thành hệ sinh thái học Tiếng Anh Tư duy dành cho người Việt. Với sứ mệnh ấy, chúng tôi hy vọng có thể kết nối người dùng khắp cả nước, tạo nên một cộng đồng học tiếng Anh Tư duy hơn, Thông minh hơn và Hiệu quả hơn.',
  },
  { type: 'h2', html: 'Nguyồn tài liệu uy tín' },
  {
    type: 'paragraph',
    html: 'Những nội dung có trên [tuhoc.dolenglish.vn](https://tuhoc.dolenglish.vn/) được soạn thảo và biên tập bởi đội ngũ giáo viên của DOL IELTS Đình Lực - Học viện Tiếng Anh hàng đầu TPHCM với Linearthinking - Hệ phương pháp Tiếng Anh Tư Duy dành cho người Việt độc quyền.',
  },
  { type: 'h2', html: 'Chính sách bảo mật' },
  {
    type: 'paragraph',
    html: 'Mọi thông tin bạn cung cấp trong quá trình khám phá trang web đều được [tuhoc.dolenglish.vn](https://tuhoc.dolenglish.vn/) bảo mật tuyệt đối. Do đó, bạn không phải lo ngại dữ liệu cá nhân bị lộ ra bên ngoài và bị sử dụng cho những mục đích xấu.',
  },
  { type: 'h2', html: 'Điều khoản sử dụng' },
  {
    type: 'paragraph',
    html: 'Người dùng chịu trách nhiệm hoàn toàn về việc sử dụng thông tin trên website này và [tuhoc.dolenglish.vn](https://tuhoc.dolenglish.vn/) không chịu trách nhiệm cho bất kỳ thiệt hại trực tiếp, gián tiếp nào phát sinh từ việc sử dụng thông tin mà chúng tôi chia sẻ.',
  },
];

/** pages/chinh-sach-bao-mat.tsx — section chính (full text dài → gap: các mục
 *  lẻ dưới cùng rút gọn, đủ heading structure 1:1). */
export const TUHOC_CHINH_SACH_BAO_MAT_BLOCKS: OneColumnBlock[] = [
  { type: 'h1', html: 'Chính sách bảo mật' },
  { type: 'h2', html: 'Chúng tôi là ai?' },
  {
    type: 'paragraph',
    html: '[tuhoc.dolenglish.vn](https://tuhoc.dolenglish.vn/) ra đời với hy vọng trở thành bạn đồng hành cùng người Việt trên hành trình học Tiếng Anh.',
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
    html: 'Nếu bạn để lại nhận xét, nhận xét và siêu dữ liệu của nó sẽ được giữ lại vô thời hạn. Điều này giúp chúng tôi có thể tự động nhận ra và phê duyệt bất kỳ nhận xét tiếp theo nào thay vì giữ chúng trong hàng đợi kiểm duyệt.',
  },
  {
    type: 'paragraph',
    html: 'Tất cả người dùng có thể xem, chỉnh sửa hoặc xóa thông tin cá nhân của họ bất kỳ lúc nào (ngoại trừ họ không thể thay đổi tên người dùng của mình). Quản trị viên trang web cũng có thể xem và chỉnh sửa thông tin đó.',
  },
  { type: 'h2', html: 'Bạn có quyền gì đối với dữ liệu của mình' },
  {
    type: 'paragraph',
    html: 'Nếu bạn có tài khoản trên trang web này hoặc đã để lại nhận xét, bạn có thể yêu cầu nhận tệp đã xuất của dữ liệu cá nhân mà chúng tôi lưu giữ về bạn, bao gồm bất kỳ dữ liệu nào bạn đã cung cấp cho chúng tôi.',
  },
  {
    type: 'paragraph',
    html: 'Bạn cũng có thể yêu cầu chúng tôi xóa mọi dữ liệu cá nhân mà chúng tôi giữ về bạn. Điều này không bao gồm bất kỳ dữ liệu nào mà chúng tôi có nghĩa vụ lưu giữ cho các mục đích quản trị, pháp lý hoặc bảo mật.',
  },
  { type: 'h2', html: 'Nơi chúng tôi gửi dữ liệu của bạn' },
  {
    type: 'paragraph',
    html: 'Nhận xét của khách truy cập có thể được kiểm tra thông qua dịch vụ phát hiện spam tự động.',
  },
];

/** pages/dieu-khoan-su-dung.tsx — section chính (update 11/12/2020). */
export const TUHOC_DIEU_KHOAN_BLOCKS: OneColumnBlock[] = [
  { type: 'h1', html: 'Điều khoản sử dụng' },
  {
    type: 'paragraph',
    html: 'Cập nhật lần cuối: ngày 11 tháng 12 năm 2020. Vui lòng đọc kỹ các điều khoản và điều kiện này trước khi sử dụng Dịch vụ của Chúng tôi.',
  },
  { type: 'h2', html: 'Giải thích và Định nghĩa' },
  { type: 'h3', html: 'Diễn dịch' },
  {
    type: 'paragraph',
    html: 'Những từ có chữ cái đầu tiên được viết hoa có nghĩa được xác định trong các điều kiện sau. Các định nghĩa sau đây sẽ có cùng ý nghĩa bất kể chúng xuất hiện ở số ít hay số nhiều.',
  },
  { type: 'h3', html: 'Các định nghĩa' },
  {
    type: 'paragraph',
    html: 'Với mục đích của các Điều khoản này: Liên kết có nghĩa là một siêu kết nối tới một trang web khác đang hoạt động và bất kỳ URL nào của nó; Quốc gia đề cập đến Việt Nam; Công ty đề cập đến DOL IELTS Đình Lực; Dịch vụ đề cập đến Website.',
  },
  { type: 'h2', html: 'Sử dụng dịch vụ' },
  {
    type: 'paragraph',
    html: 'Người dùng chịu trách nhiệm hoàn toàn về việc sử dụng thông tin trên website này và tuhoc.dolenglish.vn không chịu trách nhiệm cho bất kỳ thiệt hại trực tiếp, gián tiếp nào phát sinh từ việc sử dụng thông tin mà chúng tôi chia sẻ.',
  },
  { type: 'h2', html: 'Bản quyền và sở hữu trí tuệ' },
  {
    type: 'paragraph',
    html: 'Toàn bộ nội dung bài viết, bài test trên tuhoc.dolenglish.vn là tài sản của DOL IELTS Đình Lực. Không sao chép, tái sử dụng dưới mọi hình thức khi chưa có sự đồng ý bằng văn bản.',
  },
  { type: 'h2', html: 'Liên kết đến các website khác' },
  {
    type: 'paragraph',
    html: 'Website có thể chứa các đường dẫn liên kết đến các website khác không thuộc quyền quản lý của chúng tôi. Việc này không mang ngụ ý khuyến khích người dùng sử dụng sản phẩm, dịch vụ được thể hiện trong đó.',
  },
];

/** pages/lien-he.tsx — ContactInfo otherContacts + intro (parity 1:1). */
export const TUHOC_LIEN_HE = {
  title: 'Thông tin liên hệ',
  intro:
    'Để được hỗ trợ làm Test đầu vào miễn phí hoặc Tư vấn Khóa học IELTS tại DOL, bạn có thể liên hệ trực tiếp với DOL IELTS Đình Lực qua Hotline, Email, Inbox hoặc đến trực tiếp Trung tâm theo địa chỉ bên dưới:',
  contacts: [
    { label: 'Hotline', value: '0356 307 668', href: 'tel:+84356307668' },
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

// ─── Home landing data (getIeltsLandingApi + mapping JSON shapes) ────────────

/** home-news.mapping.json — content[].title/createdAt/page.url/page.dol.fileInfo.url */
export interface TuhocHomeNewsItem {
  title: string;
  createdAt: string;
  url: string;
  thumbnail?: string;
}

/** home-online-test-book.mapping.json — id/name/noOfTests/testTakers/thumbnail/seoPage */
export interface TuhocOnlineTestBook {
  id: string;
  name: string;
  noOfTests: number;
  testTakers: number;
  thumbnail?: string;
  url: string;
  description?: string;
}

/** getAcaStatisticByTemplateType — numberDisplayUser 4 (ieltsLandingApi). */
export interface TuhocAcaStatistic {
  name: string;
  targetScore: string;
}

export const TUHOC_HOME_NEWS: TuhocHomeNewsItem[] = [
  {
    title: 'Cách chữa bài Writing Task 2 hiệu quả cho người mới bắt đầu',
    createdAt: '2026-10-20T00:00:00.000Z',
    url: '/tuhoc/static/search',
  },
  {
    title: 'Từ vựng IELTS chủ đề Environment - kèm ví dụ chi tiết',
    createdAt: '2026-10-16T00:00:00.000Z',
    url: '/tuhoc/static/search',
  },
  {
    title: 'Linearthinking - Học từ vựng theo cụm giúp người Việt tiến bộ nhanh hơn',
    createdAt: '2026-10-08T00:00:00.000Z',
    url: '/tuhoc/static/search',
  },
];

export const TUHOC_ONLINE_TEST_BOOKS: TuhocOnlineTestBook[] = [
  {
    id: 'cambridge-19',
    name: 'Cambridge IELTS 19',
    noOfTests: 4,
    testTakers: 15200,
    url: '/tuhoc/static/full-test',
    description: 'Bộ đề IELTS Online Test chuẩn giao diện thi máy, tổng hợp từ Cambridge.',
  },
  {
    id: 'dol-practice',
    name: 'DOL Practice Test',
    noOfTests: 12,
    testTakers: 8300,
    url: '/tuhoc/static/practice-test',
    description: 'Luyện tập theo từng kỹ năng Listening - Reading - Writing - Speaking.',
  },
  {
    id: 'dol-actual',
    name: 'DOL Actual Test',
    noOfTests: 8,
    testTakers: 5600,
    url: '/tuhoc/static/full-test',
    description: 'Đề thi theo format IELTS thực tế, cập nhật theo month-of-year.',
  },
];

export const TUHOC_SKILL_PRACTICES = [
  { skill: 'READING', title: 'IELTS Reading Practice', url: '/tuhoc/static/practice-test' },
  { skill: 'LISTENING', title: 'IELTS Listening Practice', url: '/tuhoc/static/practice-test' },
  { skill: 'WRITING', title: 'Bài mẫu Writing Task 1 & Task 2', url: '/tuhoc/static/search' },
  { skill: 'SPEAKING', title: 'Bài mẫu Speaking Part 1, 2, 3', url: '/tuhoc/static/search' },
] as const;

export const TUHOC_HOME_STATISTICS: TuhocAcaStatistic[] = [
  { name: 'Minh Anh', targetScore: '7.5' },
  { name: 'Quốc Bảo', targetScore: '8.0' },
  { name: 'Thu Hà', targetScore: '7.0' },
  { name: 'Đức Anh', targetScore: '8.5' },
];

// ─── Static/** route table (doltech pages/static tree → kind) ────────────────

export const TuhocPlayerKindEnum = {
  DO_TEST: 'do-test',
  START_TEST: 'start-test',
  TEST_RESULT: 'test-result',
  VIEW_RESULT: 'view-result',
  VIEW_SOLUTION: 'view-solution',
  EXPLANATION: 'explanation',
  HISTORY: 'history',
  VOCAB: 'vocab',
} as const;

export type TuhocPlayerKind = (typeof TuhocPlayerKindEnum)[keyof typeof TuhocPlayerKindEnum];

/** Nhóm route static của doltech (pages/static/**) — path relative /static. */
export interface TuhocStaticRoute {
  /** segments sau /tuhoc/static, ['*'] khớp mọi depth của nhóm. */
  segments: string[];
  kind: TuhocPlayerKind;
  /** Nhãn nhóm hiển thị ở player (doltech title navbar). */
  label: string;
  /** Trang user-state (search/my-account/my-profile/my-rewards/test). */
  userState?: boolean;
}

export const TUHOC_STATIC_ROUTES: TuhocStaticRoute[] = [
  // full-test
  { segments: ['full-test', 'do-test', '*'], kind: TuhocPlayerKindEnum.DO_TEST, label: 'IELTS Online Test' },
  { segments: ['full-test', 'start-test', '*'], kind: TuhocPlayerKindEnum.START_TEST, label: 'IELTS Online Test' },
  { segments: ['full-test', 'test-result', '*'], kind: TuhocPlayerKindEnum.TEST_RESULT, label: 'Điểm & Answer key' },
  { segments: ['full-test', 'test-result-v2', '*', '*'], kind: TuhocPlayerKindEnum.TEST_RESULT, label: 'Điểm & Answer key' },
  { segments: ['full-test', 'view-result', '*'], kind: TuhocPlayerKindEnum.VIEW_RESULT, label: 'Điểm & Answer key' },
  { segments: ['full-test', 'view-result-v2', '*'], kind: TuhocPlayerKindEnum.VIEW_RESULT, label: 'Điểm & Answer key' },
  { segments: ['full-test', 'view-overall', '*'], kind: TuhocPlayerKindEnum.VIEW_RESULT, label: 'Điểm & Answer key' },
  { segments: ['full-test', 'explanation', '*'], kind: TuhocPlayerKindEnum.EXPLANATION, label: 'Giải thích và Hướng dẫn' },
  { segments: ['full-test', 'history', '*'], kind: TuhocPlayerKindEnum.HISTORY, label: 'Lịch sử làm bài' },
  { segments: ['full-test', 'history-v2', '*'], kind: TuhocPlayerKindEnum.HISTORY, label: 'Lịch sử làm bài' },
  { segments: ['full-test', 'complete', '*'], kind: TuhocPlayerKindEnum.TEST_RESULT, label: 'Điểm & Answer key' },
  // practice-test
  { segments: ['practice-test', 'do-test', '*'], kind: TuhocPlayerKindEnum.DO_TEST, label: 'IELTS Practice Test' },
  { segments: ['practice-test', 'start-test', '*'], kind: TuhocPlayerKindEnum.START_TEST, label: 'IELTS Practice Test' },
  { segments: ['practice-test', 'test-result', '*'], kind: TuhocPlayerKindEnum.TEST_RESULT, label: 'Điểm & Answer key' },
  { segments: ['practice-test', 'view-result', '*'], kind: TuhocPlayerKindEnum.VIEW_RESULT, label: 'Điểm & Answer key' },
  { segments: ['practice-test', 'view-result-v2', '*'], kind: TuhocPlayerKindEnum.VIEW_RESULT, label: 'Điểm & Answer key' },
  { segments: ['practice-test', 'history', '*'], kind: TuhocPlayerKindEnum.HISTORY, label: 'Lịch sử làm bài' },
  // toeic full-test (4 kỹ năng LR/SW + part lẻ)
  { segments: ['toeic', 'full-test', 'listening-reading', '*'], kind: TuhocPlayerKindEnum.DO_TEST, label: 'TOEIC Listening & Reading' },
  { segments: ['toeic', 'full-test', 'speaking-writing', '*'], kind: TuhocPlayerKindEnum.DO_TEST, label: 'TOEIC Speaking & Writing' },
  { segments: ['toeic', 'full-test', '*', 'explanation', '*'], kind: TuhocPlayerKindEnum.EXPLANATION, label: 'Giải thích và Hướng dẫn' },
  { segments: ['toeic', 'full-test', '*', 'history', '*'], kind: TuhocPlayerKindEnum.HISTORY, label: 'Lịch sử làm bài' },
  { segments: ['toeic', 'full-test', '*', 'vocab', '*'], kind: TuhocPlayerKindEnum.VOCAB, label: 'Từ vựng' },
  // toeic practice-test part lẻ (result/explanation/history/vocab)
  { segments: ['toeic', 'practice-test', '*', 'result', '*'], kind: TuhocPlayerKindEnum.TEST_RESULT, label: 'Điểm & Answer key' },
  { segments: ['toeic', 'practice-test', '*', 'explanation', '*'], kind: TuhocPlayerKindEnum.EXPLANATION, label: 'Giải thích và Hướng dẫn' },
  { segments: ['toeic', 'practice-test', '*', 'history', '*'], kind: TuhocPlayerKindEnum.HISTORY, label: 'Lịch sử làm bài' },
  { segments: ['toeic', 'practice-test', '*', 'vocab', '*'], kind: TuhocPlayerKindEnum.VOCAB, label: 'Từ vựng' },
  { segments: ['toeic', 'skill-transition', '*'], kind: TuhocPlayerKindEnum.DO_TEST, label: 'TOEIC Skill Transition' },
  // sat
  { segments: ['sat', 'full-test', '*', 'overview'], kind: TuhocPlayerKindEnum.START_TEST, label: 'SAT Full Test' },
  { segments: ['sat', 'full-test', '*', 'detail'], kind: TuhocPlayerKindEnum.START_TEST, label: 'SAT Full Test' },
  { segments: ['sat', 'full-test', '*', 'history'], kind: TuhocPlayerKindEnum.HISTORY, label: 'Lịch sử làm bài' },
  { segments: ['sat', 'full-test', '*', 'result-intro'], kind: TuhocPlayerKindEnum.TEST_RESULT, label: 'Điểm & Answer key' },
  { segments: ['sat', 'module-test', '*', 'overview'], kind: TuhocPlayerKindEnum.START_TEST, label: 'SAT Module Test' },
  { segments: ['sat', 'module-test', '*', 'detail'], kind: TuhocPlayerKindEnum.START_TEST, label: 'SAT Module Test' },
  { segments: ['sat', 'module-test', '*', 'history'], kind: TuhocPlayerKindEnum.HISTORY, label: 'Lịch sử làm bài' },
  { segments: ['sat', 'module-test', '*', 'result-intro'], kind: TuhocPlayerKindEnum.TEST_RESULT, label: 'Điểm & Answer key' },
  // dictation (view route đứng trước history/* để match specific trước)
  { segments: ['dictation', 'history', 'view', '*'], kind: TuhocPlayerKindEnum.VIEW_RESULT, label: 'Lịch sử chép chính tả' },
  { segments: ['dictation', 'history', '*'], kind: TuhocPlayerKindEnum.HISTORY, label: 'Lịch sử chép chính tả' },
  { segments: ['dictation', 'preview', '*'], kind: TuhocPlayerKindEnum.DO_TEST, label: 'Nghe chép chính tả' },
  // virtual-exam result
  { segments: ['virtual-exam', '*', '*', 'result'], kind: TuhocPlayerKindEnum.TEST_RESULT, label: 'Điểm & Answer key' },
  // user-state trang (noindex + không player)
  { segments: ['my-account'], kind: TuhocPlayerKindEnum.DO_TEST, label: 'My Account', userState: true },
  { segments: ['my-profile'], kind: TuhocPlayerKindEnum.DO_TEST, label: 'My Profile', userState: true },
  { segments: ['my-rewards'], kind: TuhocPlayerKindEnum.DO_TEST, label: 'My Rewards', userState: true },
  { segments: ['search'], kind: TuhocPlayerKindEnum.DO_TEST, label: 'Tìm kiếm', userState: true },
  { segments: ['test'], kind: TuhocPlayerKindEnum.DO_TEST, label: 'Test', userState: true },
];

export interface ResolvedTuhocStaticRoute extends TuhocStaticRoute {
  path: string;
  /** segments động — id đề / progressId (tham số cuối). */
  ids: string[];
}

/** resolveTuhocStaticPath — match theo depth cố định của cây pages/static doltech:
 *  '*' khớp ĐÚNG 1 segment động (id đề / progressId / kỹ năng), route khác khớp
 *  literal. Route specific hơn đứng trước trong TUHOC_STATIC_ROUTES. */
export function resolveTuhocStaticPath(segments: string[]): ResolvedTuhocStaticRoute | null {
  for (const route of TUHOC_STATIC_ROUTES) {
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
    return { ...route, path: `/tuhoc/static/${segments.join('/')}`, ids };
  }
  return null;
}

// ─── urlInfo builders (SEO fixture — shape UrlInfo mirror content-svc) ───────

export function tuhocHomeUrlInfo(): UrlInfo {
  return {
    metadata: {},
    canonical: '/tuhoc',
    seo: {
      dol: {
        title: TUHOC_SITE.homeTitle,
        description: TUHOC_SITE.homeDescription,
      },
      social: {
        title: TUHOC_SITE.homeTitle,
        description: TUHOC_SITE.homeDescription,
      },
      google: {
        noIndex: false,
        schemaHtml:
          '<script type="application/ld+json">{"@context":"https://schema.org","@type":"WebSite","name":"DOL IELTS Đình Lực - tuhoc.dolenglish.vn","url":"https://tuhoc.dolenglish.vn/"}</script>',
      },
    },
  };
}

export function tuhocStaticPageUrlInfo(path: string, title: string, description?: string): UrlInfo {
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

/** Trang player/user-state — doltech NextSeo noindex nofollow (test-result,
 *  history, explanation, search, my-*). */
export function tuhocPlayerUrlInfo(label: string, path: string): UrlInfo {
  const title = `${label} | ${TUHOC_SITE.domain}`;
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
