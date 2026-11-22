// SheetStartPage — màn START (public start) + DOING của kiosk sheet (WEAVER
// port doltech /sheet/*/public/[id]/index → start.tsx):
//  - START: màn giới thiệu — tái dùng IntroductionPage (port IntroductionPage
//    doltech: lời chào + info cards từng part + nút "Bắt đầu"); parts dựng từ
//    sheet.parts (config đề sheet) qua sheetPartSummaries.
//  - DOING: delegate ExamRunner NGUYÊN VẸN props pattern TestFlowPage — không
//    sửa runner: form + submitting + banner + userName + onQuit + onSubmit
//    (caller chạy submitAttempt + poll kết quả ở SheetResultPage).
import type { ReactNode } from 'react';
import { IntroductionPage } from '../../components/exam-flow/IntroductionPage';
import type { PartSummary } from '../../components/exam-flow/useExamFlow';
import { ExamRunner } from '../../components/exam/ExamRunner';
import type { ExamAnswer, ExamForm } from '../../exam-api';
import type { SheetInfo } from './sheet-model';

// ── START — public start (port IntroductionPage qua màn sheet) ───────────────

export interface SheetStartPageProps {
  sheet: SheetInfo;
  /** Info cards per part — từ sheetPartSummaries (config sheet, không phải
   * group section như TestFlowPage). */
  parts: PartSummary[];
  /** START → DOING. */
  onStart: () => void;
}

export function SheetStartPage({ sheet, parts, onStart }: SheetStartPageProps) {
  return <IntroductionPage title={sheet.title} userName="Học viên" parts={parts} onStart={onStart} />;
}

// ── DOING — vòng làm bài (delegate ExamRunner, pattern TestFlowPage) ─────────

export interface SheetDoingPageProps {
  form: ExamForm;
  /** Mutation đang chạy — khoá nav + nút nộp (ExamRunner submitting). */
  submitting: boolean;
  /** Submit với payload contract-shape — caller sinh idempotencyKey. */
  onSubmit: (answers: ExamAnswer[]) => void;
  /** Thoát (nút X topbar) — kiosk về màn login + dọn draft. */
  onQuit: () => void;
  userName?: string;
  /** Alert lỗi submit — render ngay dưới topbar runner. */
  banner?: ReactNode;
}

export function SheetDoingPage({
  form,
  submitting,
  onSubmit,
  onQuit,
  userName,
  banner,
}: SheetDoingPageProps) {
  return (
    <ExamRunner
      form={form}
      submitting={submitting}
      banner={banner}
      userName={userName}
      onQuit={onQuit}
      onSubmit={onSubmit}
    />
  );
}
