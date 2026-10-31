// SheetResultPage — màn RESULT của kiosk sheet (WEAVER port doltech
// /sheet/final-test/public/[userFinalTestId]/result.tsx → FinalTestMarking
// viewMode="public-user"). Wakii: poll attempt (useSheetAttempt live-first,
// fixture fallback); pending/partial → màn "đang chấm" (port FinishedTestContent
// copy); scored → tổng điểm + đúng/tổng từng section (perQuestion) + meta nộp.
import { Alert, Button, Spinner } from '@wakii/ui-kit';
import { colorsV2 } from '@wakii/fe-shared/dol-theme';
import type { ExamForm } from '../../exam-api';
import { useSheetAttempt, type SheetInfo } from './sheet-model';

export interface SheetResultPageProps {
  sheet: SheetInfo;
  form: ExamForm | null;
  /** RESULT terminal — reset kiosk về LOGIN cho học viên tiếp theo. */
  onFinished: () => void;
}

function formatTime(iso: string | null): string {
  return iso ? new Date(iso).toLocaleString('vi-VN') : '—';
}

/** Đúng/tổng từng section — perQuestion join form.sections (kiosk chỉ cần
 * breakdown thô; band/cefr là story ResultPage /result/:userTestId). */
function sectionSummaries(form: ExamForm | null, result: { perQuestion: { questionUuid: string; correct: boolean | null }[] }) {
  if (!form) return [];
  const byUuid = new Map(result.perQuestion.map((r) => [r.questionUuid, r]));
  return form.sections.map((section) => {
    let correct = 0;
    let pending = false;
    for (const q of section.questions) {
      const r = byUuid.get(q.uuid);
      if (!r) continue;
      if (r.correct === null) pending = true;
      else if (r.correct) correct += 1;
    }
    return { title: section.title, correct, total: section.questions.length, pending };
  });
}

export function SheetResultPage({ sheet, form, onFinished }: SheetResultPageProps) {
  const { attempt, isPending } = useSheetAttempt(sheet.attemptId);

  if (isPending && !attempt) {
    return (
      <div style={{ display: 'grid', placeItems: 'center', padding: '96px 0' }}>
        <Spinner size="large" label="Đang tải kết quả" />
      </div>
    );
  }

  // Đang chấm — port FinishedTestContent/FinishedPage copy
  if (!attempt || attempt.status === 'pending' || attempt.status === 'partial') {
    return (
      <div style={{ display: 'grid', justifyItems: 'center', gap: 16, padding: '80px 16px' }}>
        <h1 style={{ margin: 0, fontSize: 24, lineHeight: '32px', fontWeight: 700, color: colorsV2.black100 }}>
          Bạn đã hoàn thành bài test !!!
        </h1>
        <p style={{ margin: 0, maxWidth: 460, textAlign: 'center', fontSize: 16, lineHeight: '24px', color: colorsV2.black100 }}>
          Bài thi đang được chấm và sớm gửi lại kết quả cho bạn
        </p>
        <Spinner size="large" label="Đang chấm bài" />
        <p style={{ margin: 0, fontSize: 14, lineHeight: '22px', color: colorsV2.neutral140 }}>
          {sheet.title} · mã nộp bài {attempt?.submissionId ?? '—'}
        </p>
      </div>
    );
  }

  if (!attempt.result) {
    return (
      <div style={{ maxWidth: 560, margin: '0 auto', padding: '64px 16px' }}>
        <Alert type="warning" variant="outlined" message="Attempt đã chấm xong nhưng chưa có dữ liệu kết quả." />
      </div>
    );
  }

  const result = attempt.result;
  const sections = sectionSummaries(form, result);
  const correctCount = result.perQuestion.filter((r) => r.correct === true).length;

  return (
    <div style={{ width: 640, maxWidth: 'calc(100vw - 32px)', margin: '0 auto', padding: '48px 0', display: 'grid', gap: 24 }}>
      <h1 style={{ margin: 0, fontSize: 24, lineHeight: '32px', fontWeight: 600, color: colorsV2.black100 }}>
        Kết quả bài kiểm tra {sheet.title}
      </h1>

      {/* Tổng điểm — card lớn (port khối overall FinalTestMarking) */}
      <div
        style={{
          display: 'grid',
          gap: 8,
          padding: '24px 32px',
          borderRadius: 16,
          backgroundColor: colorsV2.white100,
          justifyItems: 'center',
        }}
      >
        <span style={{ fontSize: 14, lineHeight: '22px', color: colorsV2.neutral140 }}>Tổng điểm</span>
        <span style={{ fontSize: 40, lineHeight: '48px', fontWeight: 800, color: colorsV2.black100 }}>
          {result.rawScore}
          <span style={{ fontSize: 20, fontWeight: 600, color: colorsV2.neutral140 }}> / {result.maxScore}</span>
        </span>
        <span style={{ fontSize: 14, lineHeight: '22px', color: colorsV2.black80 }}>
          Trả lời đúng {correctCount}/{result.perQuestion.length} câu
        </span>
      </div>

      {/* Breakdown per section (port marking per skill — view public-user) */}
      {sections.length > 0 && (
        <div
          style={{
            display: 'grid',
            gap: 12,
            padding: '20px 24px',
            borderRadius: 16,
            backgroundColor: colorsV2.white100,
          }}
        >
          <span style={{ fontSize: 16, lineHeight: '24px', fontWeight: 600, color: colorsV2.black100 }}>
            Chi tiết từng phần
          </span>
          {sections.map((s) => (
            <div
              key={s.title}
              style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}
            >
              <span style={{ fontSize: 14, lineHeight: '22px', color: colorsV2.black80 }}>{s.title}</span>
              <span style={{ fontSize: 14, lineHeight: '22px', fontWeight: 600, color: colorsV2.black100 }}>
                {s.pending ? 'Đang chấm' : `${s.correct}/${s.total} câu đúng`}
              </span>
            </div>
          ))}
        </div>
      )}

      <p style={{ margin: 0, fontSize: 14, lineHeight: '22px', color: colorsV2.neutral140 }}>
        Nộp lúc {formatTime(attempt.submittedAt)} · chấm xong {formatTime(attempt.scoredAt)} · mã nộp bài{' '}
        {attempt.submissionId ?? '—'}
      </p>

      <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
        <Button type="primary" onClick={onFinished}>
          Kết thúc
        </Button>
      </div>
    </div>
  );
}
