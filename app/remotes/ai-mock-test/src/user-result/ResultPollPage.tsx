// ResultPollPage — port doltech apps/lms-student/.../progress/[progressId]/result.tsx:
// poll "result-check" theo chu kỳ (wakii: GET /ai/v1/grading/jobs/:id là endpoint
// kiểm tra trạng thái chấm — status 'queued' chưa xong) với loading marking modal
// (AIVirtualExamModalLoadingMarking port) đến khi scored; done → render
// AiWritingResult / AiSpeakingResult; failed → Result error + thử chấm lại.
// Copy "Đang chấm bài..." + nút "Làm tiếp bài khác" giữ nguyên văn doltech.
import { useQuery } from '@tanstack/react-query';
import { Alert, Button, Flex, Result } from '@wakii/ui-kit';
import { fetchGradingJob, ApiError, type GradingJob } from '../api';
import type { FullRunnerExam } from '../do-test/model';
import { AiSpeakingResult } from './AiSpeakingResult';
import { AiWritingResult } from './AiWritingResult';
import { LoadingMarkingModal } from './components/LoadingMarkingModal';
import { mapJobToMarkedResult } from './marked-result';

/** doltech RECHECK_TIME_IN_MILLISECOND = 5000 — wakii poll job interval mặc định. */
const DEFAULT_POLL_MS = 5000;

function describeError(err: unknown): string {
  if (err instanceof ApiError) return err.message;
  return 'Không kết nối được dịch vụ ai-grading.';
}

export interface ResultPollPageProps {
  /** Job chấm bài (handle từ POST /ai/v1/grading/jobs — response nộp không có score, §3.5). */
  jobId: string;
  exam: FullRunnerExam;
  /** Bài làm writing (hiển thị ở result) — speaking dùng audioUrl. */
  answerText?: string;
  /** URL bản ghi speaking (blob local phiên hiện tại). */
  audioUrl?: string | null;
  /** Chu kỳ poll khi job còn queued (ms). */
  pollMs?: number;
  onBack: () => void;
  onRedo?: () => void;
}

export function ResultPollPage({
  jobId,
  exam,
  answerText,
  audioUrl,
  pollMs = DEFAULT_POLL_MS,
  onBack,
  onRedo,
}: ResultPollPageProps) {
  // Result-check — poll tới khi rời 'queued' (done|failed → dừng).
  const jobQuery = useQuery({
    queryKey: ['ai-mock-test', 'full-runner', 'result-check', jobId],
    queryFn: (): Promise<GradingJob> => fetchGradingJob(jobId),
    enabled: Boolean(jobId),
    refetchInterval: (query) => (query.state.data?.status === 'queued' ? pollMs : false),
  });

  const job = jobQuery.data;

  // Chưa xong (chưa data hoặc vẫn queued) → loading marking modal (poll tiếp).
  if ((!job || job.status === 'queued') && !jobQuery.isError) {
    return <LoadingMarkingModal onViewOtherTest={onBack} />;
  }

  if (jobQuery.isError) {
    return (
      <section aria-label="Lỗi đọc kết quả" className="grid gap-4">
        <Alert
          type="error"
          message={`Không đọc được trạng thái chấm: ${describeError(jobQuery.error)}`}
          description={<Button onClick={() => void jobQuery.refetch()}>Thử lại</Button>}
        />
      </section>
    );
  }

  // done | failed (queued đã return ở trên với loading modal).
  if (!job) return null;

  if (job?.status === 'failed') {
    return (
      <Result
        status="error"
        title="Chấm điểm thất bại"
        subTitle={job.error ?? 'Provider báo lỗi không xác định.'}
        extra={
          <Flex gap="middle" wrap justify="center">
            {onRedo && (
              <Button type="primary" onClick={onRedo}>
                Làm lại bài
              </Button>
            )}
            <Button onClick={onBack}>Đổi đề</Button>
          </Flex>
        }
      />
    );
  }

  const marked = mapJobToMarkedResult(job, exam.skill);
  if (exam.skill === 'writing') {
    return (
      <AiWritingResult
        exam={exam}
        marked={marked}
        answerText={answerText ?? ''}
        onRedoTest={onRedo}
        onBack={onBack}
      />
    );
  }
  return (
    <AiSpeakingResult
      exam={exam}
      marked={marked}
      audioUrl={audioUrl}
      onRedoTest={onRedo}
      onBack={onBack}
    />
  );
}
