// templates/dolacademy-K12ExamPage.tsx — TEMPLATE DUY NHẤT phục vụ "112 trang
// lõi" pages/static/** của dolacademy (doltech copy cùng 1 page cho từng môn —
// k12/g12 × 11 môn × 4 kind + k10 + hsa — chỉ khác K12OtherCoursesEnum +
// k12LandingRoutingUrls): props {route, ids, subject} resolve từ bảng route
// lib/dolacademy-lib.ts. UI port SingleTestResultContent/BlockHistory/
// NavbarExamTestResult essentials: badge grade, tên đề, CTA sang surface wakii
// Exams và link chéo kind (result/explanation/history) như navbar doltech.
import Link from 'next/link';
import {
  DOLACADEMY_KIND_LABEL,
  K12SubjectLabelById,
  wakiiExamSurfaceUrl,
  type DolacademyGrade,
  type DolacademyKind,
  type K12SubjectId,
} from '../lib/dolacademy-lib';

export interface DolacademyK12ExamPageProps {
  kind: DolacademyKind;
  grade: DolacademyGrade;
  subject?: K12SubjectId;
  path: string;
  ids: string[];
  /** Link chéo sang kind khác cùng đề (navbar doltech). */
  relatedKinds?: Array<{ label: string; href: string }>;
}

const GRADE_LABEL: Record<DolacademyGrade, string> = {
  k12: 'K12',
  g12: 'G12 - Tốt nghiệp THPT',
  k10: 'Thi lớp 10',
  hsa: 'HSA - Đánh giá năng lực',
};

/** Đề demo khi route không có id — parity tên đề K12 (testMeta?.name). */
function testName(grade: DolacademyGrade, subject: K12SubjectId | undefined, ids: string[]): string {
  const id = ids[0] ?? 'demo';
  const subjectLabel = subject ? ` ${K12SubjectLabelById[subject]}` : '';
  return `Đề thi ${GRADE_LABEL[grade]}${subjectLabel} — đề #${id}`;
}

export const DolacademyK12ExamPage = ({
  kind,
  grade,
  subject,
  path,
  ids,
  relatedKinds,
}: DolacademyK12ExamPageProps) => {
  const surfaceUrl = wakiiExamSurfaceUrl(kind, ids[0] ?? 'demo');
  return (
    <div
      className="dolacademy-player"
      id="dolacademy-exam-player"
      data-kind={kind}
      data-grade={grade}
      data-path={path}
    >
      <span className="player-grade">{GRADE_LABEL[grade]}</span>
      <h1>{DOLACADEMY_KIND_LABEL[kind]}</h1>
      <p className="player-name">{testName(grade, subject, ids)}</p>
      <p className="player-note">
        Trình làm bài đầy đủ (đề → đáp án → nộp → kết quả) đang chạy trên nền tảng wakii Exams
        (surface /test/:id — remote exams, vertical THPT k10·k12·g12·hsa). Trang này giữ route 1:1
        doltech và trỏ sang surface đó.
      </p>
      <a className="player-cta" href={surfaceUrl}>
        {kind === 'test-result' ? 'Xem kết quả trên wakii Exams' : 'Mở trình làm bài'}
      </a>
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
