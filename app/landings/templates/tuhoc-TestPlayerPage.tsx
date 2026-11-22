// templates/tuhoc-TestPlayerPage.tsx — port khối test player doltech
// (DoTestTemplatePage/ViewSolutionTemplatePage/NavbarExamTestResult essentials)
// cho route /tuhoc/static/**. Gap có chủ ý: runner đề thi thật của wakii nằm ở
// shell /test/:id + /result/:userTestId (app/remotes/exams — THPT verticals + do
// -test UI) — trang này render khối player placeholder + CTA trỏ tới surface đó,
// kèm link chéo giữa các kind (result/history/explanation) như navbar doltech.
import Link from 'next/link';
import { wakiiExamSurfaceUrl, type TuhocStaticRoute } from '../lib/tuhoc-lib';

export interface TuhocTestPlayerPageProps {
  route: TuhocStaticRoute;
  path: string;
  ids: string[];
  /** Link chéo sang kind khác cùng đề (navbar doltech). */
  relatedKinds?: Array<{ label: string; href: string }>;
}

/** Nhãn đề demo khi route không có id — parity tên đề home-online-test-book. */
function testName(route: TuhocStaticRoute, ids: string[]): string {
  const id = ids[0] ?? 'demo';
  if (route.segments[0] === 'full-test' || route.segments[0] === 'practice-test') {
    return `${route.label} — đề #${id}`;
  }
  return `${route.label} — #${id}`;
}

export const TuhocTestPlayerPage = ({ route, path, ids, relatedKinds }: TuhocTestPlayerPageProps) => {
  const surfaceUrl = wakiiExamSurfaceUrl(route.kind, ids[0] ?? 'demo');
  return (
    <div className="tuhoc-player" id="tuhoc-test-player" data-kind={route.kind} data-path={path}>
      <span className="player-kind">{route.label}</span>
      <h1>{route.userState ? route.label : testName(route, ids)}</h1>
      {!route.userState && (
        <>
          <p className="player-name">
            Trạng thái làm bài của bạn được đồng bộ theo tài khoản (parity doltech: progress/
            attempt per user).
          </p>
          <p className="player-note">
            Trình làm bài đầy đủ (đề → đáp án → nộp → kết quả) đang chạy trên nền tảng wakii Exams
            (surface /test/:id — remote exams). Trang này giữ route 1:1 doltech và trỏ sang surface
            đó.
          </p>
          <a className="player-cta" href={surfaceUrl}>
            Mở trình làm bài — đề #{ids[0] ?? 'demo'}
          </a>
        </>
      )}
      {route.userState && (
        <p className="player-note">
          Đây là trang trạng thái người dùng (doltech render sau đăng nhập). Bật đăng nhập trên nền
          tảng wakii để dùng đầy đủ.
        </p>
      )}
      {relatedKinds && relatedKinds.length > 0 && (
        <div className="player-links">
          {relatedKinds.map((item) => (
            <Link key={item.href} href={item.href}>
              {item.label}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
};
