// ExamPage — student flow /exam/:id: exam runner (WEAVER port doltech
// student-do-test) → submit (202 + handle) → poll attempt → kết quả.
// Nguồn dữ liệu: exams-svc qua exam-api.ts (contract exams.yaml) — giữ nguyên
// fetch contract của bản T4 cũ (fetchForm/fetchAttempt/submitAttempt, poll
// pending/partial 1s). FormView plain-form cũ được thay bằng ExamRunner
// (top bar + palette + 2-pane/dol listening + bottom nav + TimeUpModal +
// ContinueModal); renderers @wakii/fe-shared/question render câu hiện tại.
import { useMemo } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  Badge,
  Button,
  Card,
  Progress,
  Result,
  Skeleton,
  Spinner,
  Statistic,
  Tag,
} from '@wakii/ui-kit';
import {
  ApiError,
  type ExamAttempt,
  type ExamAnswer,
  type ExamForm,
  fetchAttempt,
  fetchForm,
  flattenQuestions,
  submitAttempt,
} from '../exam-api';
import { ExamRunner } from '../components/exam/ExamRunner';

/** Chu kỳ poll attempt khi đang pending/partial (ms). */
export const POLL_INTERVAL_MS = 1_000;

const SEMANTIC_LABEL: Record<string, string> = {
  'single-choice': 'Chọn một đáp án',
  'multi-choice': 'Chọn nhiều đáp án',
  'three-way': 'Đúng / Sai / Không đề cập',
  'select-per-statement': 'Chọn theo phát biểu',
  'text-blank': 'Điền vào chỗ trống',
  'select-into-blank': 'Chọn vào chỗ trống',
  'drag-pair': 'Ghép cặp',
  'ordered-list': 'Sắp xếp thứ tự',
  'record-audio': 'Ghi âm',
  categorize: 'Phân loại',
};

function isApiError(err: unknown): err is ApiError {
  return err instanceof ApiError;
}

function PageContainer({ children }: { children: React.ReactNode }) {
  return <div className="mx-auto w-full max-w-3xl px-4 py-6">{children}</div>;
}

function ScoringView({ attempt }: { attempt: ExamAttempt }) {
  return (
    <PageContainer>
      <Card className="text-center">
        <div className="flex flex-col items-center gap-3 py-6">
          <Spinner size="large" label="Đang chấm bài" />
          <p className="text-h3 font-semibold text-ink">
            {attempt.status === 'partial' ? 'Đã chấm phần tự động — đang chờ AI chấm câu ghi âm…' : 'Đã nhận bài — đang chấm…'}
          </p>
          <p className="text-meta text-ink3">
            Mã nộp bài: <code className="text-ink2">{attempt.submissionId}</code>
          </p>
        </div>
      </Card>
    </PageContainer>
  );
}

function ResultView({ form, attempt }: { form: ExamForm; attempt: ExamAttempt }) {
  const result = attempt.result;
  const questions = useMemo(() => flattenQuestions(form), [form]);
  const byUuid = useMemo(
    () => new Map((result?.perQuestion ?? []).map((r) => [r.questionUuid, r])),
    [result],
  );
  const percent = result && result.maxScore > 0 ? Math.round((result.rawScore / result.maxScore) * 100) : 0;

  return (
    <PageContainer>
      <Card
        title={<h1 className="text-h2 font-semibold text-ink">Kết quả — {form.title}</h1>}
        extra={<Tag>{attempt.status === 'scored' ? 'Đã chấm xong' : attempt.status}</Tag>}
      >
        {result ? (
          <>
            <div className="flex flex-wrap items-center gap-8">
              <Statistic title="Điểm" value={result.rawScore} suffix={`/ ${result.maxScore}`} />
              <div className="min-w-48 flex-1">
                <Progress percent={percent} ariaLabel="Tiến độ điểm" status={percent === 100 ? 'success' : 'normal'} />
              </div>
            </div>
            <ol className="mt-5 flex flex-col gap-2">
              {questions.map((q, i) => {
                const r = byUuid.get(q.uuid);
                const badge =
                  r?.correct === true ? (
                    <Badge status="success" text="Đúng" />
                  ) : r?.correct === false ? (
                    <Badge status="error" text="Sai" />
                  ) : (
                    <Badge status="processing" text="Chờ AI" />
                  );
                return (
                  <li
                    key={q.uuid}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-s1 px-3 py-2"
                  >
                    <span className="text-body text-ink2">
                      Câu {i + 1} — {SEMANTIC_LABEL[q.semantic] ?? q.semantic}
                    </span>
                    <span className="flex items-center gap-2">
                      {badge}
                      <span className="text-meta tabular-nums text-ink3">
                        {r?.score ?? 0}/{r?.maxScore ?? 1}
                      </span>
                    </span>
                  </li>
                );
              })}
            </ol>
            <p className="mt-4 text-meta text-ink3">
              Nộp lúc {attempt.submittedAt ?? '—'} · chấm xong {attempt.scoredAt ?? '—'} · mã nộp bài{' '}
              <code className="text-ink2">{attempt.submissionId}</code>
            </p>
          </>
        ) : (
          <Alert type="warning" variant="outlined" message="Attempt đã chấm xong nhưng chưa có dữ liệu kết quả." />
        )}
        <div className="mt-5">
          <Link to="/">
            <Button type="default">Về trang chủ</Button>
          </Link>
        </div>
      </Card>
    </PageContainer>
  );
}

export function ExamPage() {
  const { id = '' } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const formQuery = useQuery({
    queryKey: ['exam-form', id],
    queryFn: () => fetchForm(id),
    enabled: id !== '',
    retry: false,
  });

  const form = formQuery.data;
  const attemptId = form?.mockAttemptId;

  // Attempt poll — chỉ refetch định kỳ khi đang pending/partial; open/scored đứng yên.
  const attemptQuery = useQuery({
    queryKey: ['exam-attempt', attemptId],
    queryFn: () => fetchAttempt(attemptId!),
    enabled: !!attemptId,
    retry: false,
    refetchInterval: (query) => {
      const status = query.state.data?.status;
      return status === 'pending' || status === 'partial' ? POLL_INTERVAL_MS : false;
    },
  });

  const submitMutation = useMutation({
    mutationFn: (vars: { attemptId: string; idempotencyKey: string; answers: ExamAnswer[] }) =>
      submitAttempt(vars.attemptId, vars.idempotencyKey, vars.answers),
    onSuccess: (_data, vars) => {
      // 202 + handle → view flip sang Scoring/Result qua attempt query (refetch ngay)
      void queryClient.invalidateQueries({ queryKey: ['exam-attempt', vars.attemptId] });
    },
    onError: (_err, vars) => {
      // 409 = attempt đã đóng từ phiên khác — kéo attempt mới nhất để flip view nếu đã scored
      void queryClient.invalidateQueries({ queryKey: ['exam-attempt', vars.attemptId] });
    },
  });

  if (formQuery.isPending) {
    return (
      <PageContainer>
        <Card loading />
        <Skeleton variant="text" count={4} className="mt-4" />
      </PageContainer>
    );
  }

  if (formQuery.isError || !form) {
    const err = formQuery.error;
    if (isApiError(err) && err.status === 404) {
      return (
        <PageContainer>
          <Result
            status="404"
            title="Không tìm thấy đề thi"
            subTitle={`formId: ${id}`}
            extra={
              <Link to="/">
                <Button type="primary">Về trang chủ</Button>
              </Link>
            }
          />
        </PageContainer>
      );
    }
    return (
      <PageContainer>
        <Alert
          type="error"
          variant="outlined"
          message={err instanceof Error ? err.message : 'Không tải được đề thi.'}
        />
        <div className="mt-3">
          <Button onClick={() => void formQuery.refetch()}>Thử lại</Button>
        </div>
      </PageContainer>
    );
  }

  const status = attemptQuery.data?.status ?? 'open';
  if (status === 'scored' && attemptQuery.data) {
    return <ResultView form={form} attempt={attemptQuery.data} />;
  }
  if ((status === 'pending' || status === 'partial') && attemptQuery.data) {
    return <ScoringView attempt={attemptQuery.data} />;
  }

  const submitError = submitMutation.error;
  const errorBanner = submitError ? (
    <div style={{ padding: '8px 24px' }}>
      <Alert
        type="error"
        variant="outlined"
        message={
          isApiError(submitError) && submitError.status === 409
            ? 'Bài thi này đã được nộp từ một phiên khác.'
            : isApiError(submitError) && submitError.status === 401
              ? 'Phiên đăng nhập hết hạn — vui lòng đăng nhập lại.'
              : submitError.message
        }
      />
    </div>
  ) : undefined;

  return (
    <ExamRunner
      form={form}
      submitting={submitMutation.isPending}
      banner={errorBanner}
      userName="Học viên"
      onQuit={() => navigate('/')}
      onSubmit={(answers) => {
        // Durable-accept — contract giữ nguyên bản T4: 202 + handle, poll flip view
        submitMutation.mutate({
          attemptId: form.mockAttemptId,
          idempotencyKey: crypto.randomUUID(),
          answers,
        });
      }}
    />
  );
}
