// AiMockTestPage — expose `./AiMockTestPage` (registry conventions/08), shell mount vào route
// /ai-mock-test (RequireAuth; QueryClient do shell cấp — KHÔNG wrap lại provider).
// Luồng S1 (spec slice): chọn đề (catalog FE-side, exams.ts) → làm bài ghi âm
// (speech-token gate — api.ts fetchSpeechToken) → nộp (POST grading/jobs, 202 +
// jobId — KHÔNG bao giờ có score trong response nộp, §3.5) → xem kết quả (poll
// GET jobs/:id tới khi status done|failed).
// Chấm điểm async: queued → Spinner + skeleton; done → Result + Statistic score/subscores;
// failed → Result error + thử chấm lại (enqueue job mới cùng attempt).
// DEFAULT EXPORT BẮT BUỘC — RemoteSlot render module.default (mirror ActivityPage).
import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import {
  Alert,
  Button,
  Card,
  Flex,
  Result,
  Skeleton,
  Spinner,
  Statistic,
  Steps,
  Tag,
} from '@wakii/ui-kit';
import { ApiError, fetchGradingJob, fetchSpeechToken, submitGradingJob, type GradingJob } from './api';
import { AiMockTestRunner } from './do-test/AiMockTestRunner';
import { FULL_RUNNER_EXAMS, type FullRunnerExam } from './do-test/model';
import { RecorderPanel } from './components/RecorderPanel';
import { MOCK_EXAMS, type MockExam } from './exams';
import { formatSec, useSpeechRecorder } from './useSpeechRecorder';

const POLL_INTERVAL_MS = 1500;

// HOI-14: thêm stage 'full-runner' — luồng doltech (start-check → doing → poll
// result) chạy song song ADDITIVE với luồng S1 gốc (không đổi behaviour cũ).
type Stage = 'start' | 'exam' | 'result' | 'full-runner';

const STEPS = [{ title: 'Chọn đề' }, { title: 'Làm bài' }, { title: 'Xem kết quả' }];

/** Nhãn subscore known keys (fake provider trả accuracy/fluency/coherence —
 * grading/fake.ts); key lạ → hiển thị nguyên văn, không tự bịa. */
const SUBSCORE_LABELS: Record<string, string> = {
  accuracy: 'Độ chính xác',
  fluency: 'Trôi chảy',
  coherence: 'Mạch lạc',
};

function describeError(err: unknown): string {
  if (err instanceof ApiError) {
    return err.message;
  }
  return 'Không kết nối được dịch vụ ai-grading.';
}

export interface AiMockTestPageProps {
  /** Chu kỳ poll GET jobs/:id khi job còn queued (ms). */
  pollMs?: number;
}

export function AiMockTestPage({ pollMs = POLL_INTERVAL_MS }: AiMockTestPageProps) {
  const [stage, setStage] = useState<Stage>('start');
  const [exam, setExam] = useState<MockExam | null>(null);
  const [attemptId, setAttemptId] = useState<string | null>(null);
  const [jobId, setJobId] = useState<string | null>(null);
  // HOI-14 full-runner: đề đang chạy + key để remount runner khi "Làm lại".
  const [fullExam, setFullExam] = useState<FullRunnerExam | null>(null);
  const [fullRunKey, setFullRunKey] = useState(0);
  const recorder = useSpeechRecorder({ maxDurationSec: exam?.durationSec ?? 60 });

  // speech-token — CỔNG cấp quyền ghi âm (§3.3): key theo attemptId để "Làm lại đề
  // này" (attempt mới) luôn refetch token mới thay vì ăn cache cũ có thể đã hết hạn.
  const tokenQuery = useQuery({
    queryKey: ['ai-mock-test', 'speech-token', attemptId],
    queryFn: fetchSpeechToken,
    enabled: stage === 'exam' && attemptId !== null,
  });
  const tokenError = tokenQuery.error ? describeError(tokenQuery.error) : null;
  const tokenReady = tokenQuery.isSuccess;

  // Nộp bài — 202 + handle (§3.5): response chỉ có jobId, KHÔNG score.
  const submitMutation = useMutation({
    mutationFn: submitGradingJob,
    onSuccess: (res) => {
      setJobId(res.jobId);
      setStage('result');
    },
  });

  // Kết quả — poll GET jobs/:id tới khi rời 'queued' (done|failed → dừng poll).
  const jobQuery = useQuery({
    queryKey: ['ai-mock-test', 'grading-job', jobId],
    queryFn: () => fetchGradingJob(jobId as string),
    enabled: stage === 'result' && jobId !== null,
    refetchInterval: (query) => (query.state.data?.status === 'queued' ? pollMs : false),
  });
  const job: GradingJob | undefined = jobQuery.data;

  const startExam = (picked: MockExam) => {
    recorder.reset();
    setExam(picked);
    setAttemptId(crypto.randomUUID());
    setJobId(null);
    setStage('exam');
  };

  const backToStart = () => {
    recorder.reset();
    setStage('start');
  };

  // HOI-14: vào full-runner (start-check → doing → poll → result).
  const startFullRunner = (picked: FullRunnerExam) => {
    recorder.reset();
    setFullExam(picked);
    setFullRunKey((k) => k + 1);
    setStage('full-runner');
  };

  const handleSubmit = () => {
    if (!exam || !attemptId || !recorder.blob) return;
    void submitMutation.mutate({
      attemptId,
      kind: 'speaking',
      prompt: exam.prompt,
      // S1 chưa có media-svc upload — key quy ước cho audioRef; provider fake chỉ hash
      audioRef: `attempt/${attemptId}/answer.webm`,
    });
  };

  // full-runner nằm ở bước "Làm bài" (nội bộ runner tự có start-check → doing).
  const stepCurrent = stage === 'start' ? 0 : stage === 'result' ? 2 : 1;

  return (
    <section aria-label="AI Mock Test" className="grid gap-6">
      <header className="grid gap-2">
        <h1 className="m-0 text-h1">AI Mock Test</h1>
        <p className="m-0 text-ink2">
          Luyện thi nói tiếng Anh — chọn đề, ghi âm câu trả lời rồi xem kết quả chấm tự động
          (accuracy · fluency · coherence).
        </p>
      </header>

      <Steps items={STEPS} current={stepCurrent} />

      {stage === 'start' && (
        <div aria-label="Danh sách đề" className="grid gap-4 grid-cols-[repeat(auto-fill,minmax(260px,1fr))]">
          {MOCK_EXAMS.map((e) => (
            <Card
              key={e.id}
              title={e.title}
              extra={<Tag>{e.level}</Tag>}
              hoverable
              size="small"
              actions={[
                <Button key="start" type="primary" onClick={() => startExam(e)}>
                  Bắt đầu
                </Button>,
              ]}
            >
              <p className="m-0 text-ink2">{e.description}</p>
              <p className="mt-2 mb-0 text-label text-ink3">
                Nói — tối đa {formatSec(e.durationSec)}
              </p>
            </Card>
          ))}
        </div>
      )}

      {/* HOI-14 (additive) — catalog full-runner: luồng doltech start-check → làm bài
       * → chờ chấm (modal) → kết quả band + per-criteria + improvement/vocab cards. */}
      {stage === 'start' && (
        <section aria-label="Danh sách đề full runner" className="grid gap-4">
          <h2 className="m-0 text-h2">Full runner — Writing &amp; Speaking (luồng doltech)</h2>
          <div className="grid gap-4 grid-cols-[repeat(auto-fill,minmax(260px,1fr))]">
            {FULL_RUNNER_EXAMS.map((e) => (
              <Card
                key={e.id}
                title={e.title}
                extra={
                  <Flex gap="small" wrap>
                    <Tag>{e.level}</Tag>
                    <Tag>{e.skill === 'writing' ? 'Writing' : 'Speaking'}</Tag>
                  </Flex>
                }
                hoverable
                size="small"
                actions={[
                  <Button
                    key="start-full"
                    type="primary"
                    onClick={() => startFullRunner(e)}
                    aria-label={`Bắt đầu full runner ${e.title}`}
                  >
                    Bắt đầu
                  </Button>,
                ]}
              >
                <p className="m-0 text-ink2">{e.description}</p>
                <p className="mt-2 mb-0 text-label text-ink3">
                  {e.skill === 'writing'
                    ? `Viết — ${e.minWords}–${e.maxWords} từ`
                    : `Nói — tối đa ${formatSec(e.durationSec)}`}
                </p>
              </Card>
            ))}
          </div>
        </section>
      )}

      {stage === 'full-runner' && fullExam && (
        <AiMockTestRunner
          key={fullRunKey}
          exam={fullExam}
          pollMs={pollMs}
          onExit={backToStart}
          onRestart={() => startFullRunner(fullExam)}
        />
      )}

      {stage === 'exam' && exam && (
        <section aria-label={`Làm bài — ${exam.title}`} className="grid gap-4">
          <Card
            title={exam.title}
            extra={
              <Flex gap="small" wrap>
                <Tag>{exam.level}</Tag>
                <Tag>Tối đa {formatSec(exam.durationSec)}</Tag>
              </Flex>
            }
          >
            <p className="m-0 text-label text-ink3">Đề bài</p>
            <div className="mt-1 rounded-2 bg-s3 p-4 text-ink">{exam.prompt}</div>

            {/* speech-token — lỗi thì khoá ghi âm và báo đúng nguyên nhân */}
            <div className="mt-4">
              {tokenError ? (
                <Alert
                  type="error"
                  message={`Không lấy được speech-token: ${tokenError}`}
                  description="Kiểm tra ai-grading-svc đang chạy rồi thử lại."
                />
              ) : tokenQuery.isPending ? (
                <Spinner label="Đang lấy speech-token" size="small" />
              ) : (
                tokenQuery.data && (
                  <Alert
                    type="info"
                    variant="outlined"
                    message={`Speech-token sẵn sàng (mode: ${tokenQuery.data.mode}, TTL ${tokenQuery.data.expiresIn}s).`}
                    description={tokenQuery.data.note}
                  />
                )
              )}
            </div>

            <RecorderPanel
              recorder={recorder}
              maxDurationSec={exam.durationSec}
              tokenReady={tokenReady}
            />
          </Card>

          {submitMutation.isError && (
            <Alert
              type="error"
              message={`Nộp bài thất bại: ${describeError(submitMutation.error)}`}
            />
          )}

          <Flex justify="end" gap="middle">
            <Button onClick={backToStart}>Đổi đề</Button>
            <Button
              type="primary"
              loading={submitMutation.isPending}
              disabled={!recorder.blob}
              onClick={handleSubmit}
            >
              Nộp bài
            </Button>
          </Flex>
        </section>
      )}

      {stage === 'result' && (
        <section aria-label="Kết quả bài thi" className="grid gap-4">
          {/* queued / chưa có data — poll tiếp (refetchInterval), Skeleton mô tả kết quả đang tới.
           * LƯU Ý: điều kiện là !job || queued — isPending chỉ đúng trước response ĐẦU, các
           * poll sau vẫn queued mà data đã có (isPending=false) → không được bỏ khối này. */}
          {(!job || job.status === 'queued') && jobId && (
            <div role="status" className="grid justify-items-center gap-3 py-8">
              <Spinner label="Đang chấm bài" />
              <p className="m-0 text-ink2">
                Đã nhận bài — job <code className="text-label">{jobId.slice(0, 8)}…</code> đang chờ
                provider chấm (tự cập nhật).
              </p>
              <Skeleton variant="row" count={2} className="w-full max-w-[560px]" />
            </div>
          )}

          {jobQuery.isError && (
            <Alert
              type="error"
              message={`Không đọc được trạng thái job: ${describeError(jobQuery.error)}`}
              description={
                <Button onClick={() => void jobQuery.refetch()}>Thử lại</Button>
              }
            />
          )}

          {job && job.status === 'done' && (
            <Result
              status="success"
              title="Đã chấm xong"
              subTitle={
                <span>
                  Đề <strong>{exam?.title}</strong> — chấm bởi provider{' '}
                  <Tag>{job.provider ?? 'unknown'}</Tag>
                </span>
              }
              extra={
                <Flex gap="middle" wrap justify="center">
                  <Button type="primary" onClick={() => exam && startExam(exam)}>
                    Làm lại đề này
                  </Button>
                  <Button onClick={backToStart}>Đổi đề</Button>
                </Flex>
              }
            >
              <Flex gap="middle" wrap justify="center" className="mt-2">
                <Statistic title="Tổng điểm" value={job.result?.score} suffix="/100" />
                {Object.entries(job.result?.subscores ?? {}).map(([key, value]) => (
                  <Statistic
                    key={key}
                    title={SUBSCORE_LABELS[key] ?? key}
                    value={value}
                  />
                ))}
              </Flex>
            </Result>
          )}

          {job && job.status === 'failed' && (
            <Result
              status="error"
              title="Chấm điểm thất bại"
              subTitle={job.error ?? 'Provider báo lỗi không xác định.'}
              extra={
                <Flex gap="middle" wrap justify="center">
                  <Button
                    type="primary"
                    loading={submitMutation.isPending}
                    onClick={handleSubmit}
                  >
                    Thử chấm lại
                  </Button>
                  <Button onClick={backToStart}>Đổi đề</Button>
                </Flex>
              }
            />
          )}
        </section>
      )}
    </section>
  );
}

export default AiMockTestPage;
