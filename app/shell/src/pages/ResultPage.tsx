// ResultPage — màn kết quả thi của học sinh (port doltech student-test-result;
// component tự chứa — nhận `userTestId` = attemptId, hoặc qua route wrapper
// ResultPageRoute đọc param `:userTestId`). Route wiring do owner App.tsx sau.
//
// Data: exam-api fetchAttempt (scored result: rawScore/maxScore/scaled
// ielts-band/perQuestion) + fetchForm (đề hiển thị lại từng câu read-only qua
// renderer @wakii/fe-shared/question). Band từ scaled.overall (server là scorer
// duy nhất — R3), fallback bandFromRaw (model.ts).
import { useMemo } from 'react';
import { Link, useParams } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { Alert, Button, Card, Result, Skeleton, Spinner } from '@wakii/ui-kit';
import { isIeltsBandScaled, fetchAttempt, fetchForm, type ExamQuestion, type QuestionResult } from '../exam-api';
import { bandFromResult, buildPaletteGroups, skillSummaries } from '../components/exam-result/model';
import { ResultLayout } from '../components/exam-result/ResultLayout';
import type { QuestionResultEntry } from '../components/exam-result/QuestionResultList';

function PageContainer({ children }: { children: React.ReactNode }) {
  return <div className="mx-auto w-full max-w-5xl px-4 py-6">{children}</div>;
}

function formatTime(iso: string | null): string {
  return iso ? new Date(iso).toLocaleString('vi-VN') : '—';
}

/** Gộp form + perQuestion → danh sách entry đánh số liên tục qua section. */
export function buildEntries(
  sections: { questions: ExamQuestion[] }[],
  perQuestion: QuestionResult[],
): QuestionResultEntry[] {
  const byUuid = new Map(perQuestion.map((r) => [r.questionUuid, r]));
  const entries: QuestionResultEntry[] = [];
  let no = 0;
  for (const section of sections) {
    for (const question of section.questions) {
      no += 1;
      entries.push({ no, question, result: byUuid.get(question.uuid) });
    }
  }
  return entries;
}

export interface ResultPageProps {
  /** attemptId — handle kết quả (doltech userTestId). */
  userTestId: string;
}

export function ResultPage({ userTestId }: ResultPageProps) {
  const attemptQuery = useQuery({
    queryKey: ['exam-attempt', userTestId],
    queryFn: () => fetchAttempt(userTestId),
    enabled: userTestId !== '',
    retry: false,
  });

  const attempt = attemptQuery.data;
  const formQuery = useQuery({
    queryKey: ['exam-form', attempt?.formId],
    queryFn: () => fetchForm(attempt!.formId),
    enabled: Boolean(attempt?.formId),
    retry: false,
  });
  const form = formQuery.data;

  const entries = useMemo(
    () => (form && attempt?.result ? buildEntries(form.sections, attempt.result.perQuestion) : []),
    [form, attempt?.result],
  );
  const paletteGroups = useMemo(
    () => (form && attempt?.result ? buildPaletteGroups(form.sections, attempt.result.perQuestion) : []),
    [form, attempt?.result],
  );

  if (attemptQuery.isPending) {
    return (
      <PageContainer>
        <Card loading />
        <Skeleton variant="text" count={4} className="mt-4" />
      </PageContainer>
    );
  }

  if (attemptQuery.isError || !attempt) {
    return (
      <PageContainer>
        <Result
          status="404"
          title="Không tìm thấy bài làm"
          subTitle={`userTestId: ${userTestId}`}
          extra={
            <Link to="/">
              <Button type="primary">Về trang chủ</Button>
            </Link>
          }
        />
      </PageContainer>
    );
  }

  // Chưa chấm xong (pending/partial) — view chấm điểm như ExamPage ScoringView.
  if (attempt.status !== 'scored') {
    return (
      <PageContainer>
        <Card className="text-center">
          <div className="flex flex-col items-center gap-3 py-6">
            <Spinner
              size="large"
              label={attempt.status === 'partial' ? 'Đã chấm phần tự động — đang chờ AI chấm câu ghi âm…' : 'Đang chấm bài'}
            />
            <p className="text-meta text-ink3">
              Mã nộp bài: <code className="text-ink2">{attempt.submissionId ?? '—'}</code>
            </p>
          </div>
        </Card>
      </PageContainer>
    );
  }

  if (!attempt.result) {
    return (
      <PageContainer>
        <Alert type="warning" variant="outlined" message="Attempt đã chấm xong nhưng chưa có dữ liệu kết quả." />
      </PageContainer>
    );
  }

  const result = attempt.result;
  const scaledRaw = result.scaled ?? null;
  const scaled = isIeltsBandScaled(scaledRaw) ? scaledRaw : null;
  const band = bandFromResult(result);
  const correctCount = result.perQuestion.filter((r) => r.correct === true).length;
  const skills = form ? skillSummaries(form.sections, result) : [];

  return (
    <PageContainer>
      <ResultLayout
        title={form?.title ?? attempt.formId}
        band={band}
        correctCount={correctCount}
        totalCount={result.maxScore}
        cefr={scaled?.cefr ?? null}
        skills={skills}
        entries={entries}
        sectionGroups={paletteGroups}
        meta={
          <span className="text-meta text-ink3">
            Nộp lúc {formatTime(attempt.submittedAt)} · chấm xong {formatTime(attempt.scoredAt)} · mã nộp bài{' '}
            <code className="text-ink2">{attempt.submissionId ?? '—'}</code>
          </span>
        }
        headerExtra={
          <Link to="/">
            <Button type="default">Về trang chủ</Button>
          </Link>
        }
      />
    </PageContainer>
  );
}

/** Route wrapper — owner wire `<Route path="/result/:userTestId" element={…}/>`. */
export function ResultPageRoute() {
  const { userTestId = '' } = useParams<{ userTestId: string }>();
  return <ResultPage userTestId={userTestId} />;
}
