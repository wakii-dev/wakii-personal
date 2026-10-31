// TestFlowPage — state machine màn hình quanh bài thi (WEAVER port doltech
// DoEntranceTest). Nạp attempt cùng pattern ExamPage (fetchForm/fetchAttempt/
// submitAttempt qua exam-api.ts) rồi render theo flow state của useExamFlow:
// INTRODUCTION → INTRO_QUESTION → [device check] → QUESTION (delegate
// ExamRunner — không sửa runner) → FINISH → SUBMITTED; guards IN_PROGRESS
// (draft resume) + EXPIRED (contract chưa có dueDate → không kích hoạt).
// TODO(route): chưa mount vào App.tsx (scope guard) — dự kiến /test/:id.
import { useMemo } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Alert, Button, Card, Result, Skeleton } from '@wakii/ui-kit';
import {
  ApiError,
  type ExamAnswer,
  fetchAttempt,
  fetchForm,
  submitAttempt,
} from '../exam-api';
import { ExamRunner } from '../components/exam/ExamRunner';
import { loadExamDraft } from '../components/exam/examDraft';
import { sectionSkillOf } from '../components/exam/examModel';
import { ExpiredPage } from '../components/exam-flow/ExpiredPage';
import { FinishedPage } from '../components/exam-flow/FinishedPage';
import { IntroductionPage } from '../components/exam-flow/IntroductionPage';
import { InprogressPage } from '../components/exam-flow/InprogressPage';
import { PreparationPage } from '../components/exam-flow/PreparationPage';
import { SubmittedPage } from '../components/exam-flow/SubmittedPage';
import {
  SKILL_DISPLAY,
  buildPartSummaries,
  draftRemainingSec,
  startTargetOf,
  useExamFlow,
} from '../components/exam-flow/useExamFlow';

/** Chu kỳ poll attempt khi đang pending/partial (ms) — như ExamPage. */
export const POLL_INTERVAL_MS = 1_000;

function PageContainer({ children }: { children: React.ReactNode }) {
  return <div className="mx-auto w-full max-w-3xl px-4 py-6">{children}</div>;
}

function isApiError(err: unknown): err is ApiError {
  return err instanceof ApiError;
}

export function TestFlowPage() {
  const { id = '' } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const formQuery = useQuery({
    queryKey: ['test-flow-form', id],
    queryFn: () => fetchForm(id),
    enabled: id !== '',
    retry: false,
  });

  const form = formQuery.data;
  const attemptId = form?.mockAttemptId;

  // Attempt poll — refetch định kỳ khi pending/partial (đang chấm), open/scored đứng yên.
  const attemptQuery = useQuery({
    queryKey: ['test-flow-attempt', attemptId],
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
      // 202 + handle → flow flip QUESTION → FINISH, poll kéo scored → SUBMITTED
      void queryClient.invalidateQueries({ queryKey: ['test-flow-attempt', vars.attemptId] });
    },
    onError: (_err, vars) => {
      // 409 = attempt đã đóng từ phiên khác — kéo attempt mới nhất để flip view
      void queryClient.invalidateQueries({ queryKey: ['test-flow-attempt', vars.attemptId] });
    },
  });

  const flow = useExamFlow({ formId: form?.id ?? id, attemptStatus: attemptQuery.data?.status });

  const parts = useMemo(() => (form ? buildPartSummaries(form) : []), [form]);
  const firstPart = parts[0];

  // Resume data cho InprogressPage — port currentPartData/remainTime (skill của
  // section hiện tại trong draft → tên part + giây còn lại)
  const draft = useMemo(() => (form ? loadExamDraft(form.id) : null), [form]);
  const resumeSkillLabel = useMemo(() => {
    if (!form || !draft || form.sections.length === 0) return 'Reading';
    const section =
      form.sections[Math.min(Math.max(draft.sectionIndex, 0), form.sections.length - 1)];
    if (!section) return 'Reading';
    const skill = sectionSkillOf(section);
    return parts.find((part) => part.skill === skill)?.name ?? SKILL_DISPLAY[skill];
  }, [form, draft, parts]);
  const resumeRemainingSec = form ? draftRemainingSec(form, draft) : 0;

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

  switch (flow.state) {
    case 'INTRO_QUESTION':
      return (
        <PreparationPage
          part={firstPart}
          phase="guide"
          onStart={() => flow.transition(startTargetOf(firstPart?.skill ?? 'reading'))}
        />
      );
    case 'LISTENING_PREPARATION':
    case 'SPEAKING_PREPARATION':
      return (
        <PreparationPage
          part={firstPart}
          phase="device"
          onStart={() => flow.transition('QUESTION')}
        />
      );
    case 'QUESTION':
      // Delegate vòng làm bài cho ExamRunner (giữ nguyên props như ExamPage)
      return (
        <ExamRunner
          form={form}
          submitting={submitMutation.isPending}
          banner={errorBanner}
          userName="Học viên"
          onQuit={() => navigate('/')}
          onSubmit={(answers) => {
            // Durable-accept — 202 + handle; flip QUESTION → FINISH do attempt
            // poll lái (onSuccess invalidate → status pending/partial → guard),
            // submit lỗi thì runner đứng yên để hiện banner (như ExamPage).
            submitMutation.mutate({
              attemptId: form.mockAttemptId,
              idempotencyKey: crypto.randomUUID(),
              answers,
            });
          }}
        />
      );
    case 'IN_PROGRESS':
      return (
        <InprogressPage
          skillLabel={resumeSkillLabel}
          remainingSec={resumeRemainingSec}
          onContinue={() => flow.transition('QUESTION')}
        />
      );
    case 'FINISH':
      return <FinishedPage />;
    case 'SUBMITTED':
      return <SubmittedPage program={form.vertical} />;
    case 'EXPIRED':
      return <ExpiredPage />; // contract chưa có dueDate — chỉ hiển thị khi force
    case 'INTRODUCTION':
    default:
      return (
        <IntroductionPage
          title={form.title}
          userName="Học viên"
          parts={parts}
          onStart={() => flow.transition('INTRO_QUESTION')}
        />
      );
  }
}
