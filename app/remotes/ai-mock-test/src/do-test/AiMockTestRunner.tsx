// AiMockTestRunner — HOI-14 flow coordinator, port nhịp student flow doltech:
//   [testId]/start-check (StartCheckPage — mic gate speaking, writing skip)
//   → progress/[progressId]/index (DoingPage theo skill)
//   → submit (POST grading/jobs — 202 + jobId, KHÔNG score trong response §3.5)
//   → progress/[progressId]/result (ResultPollPage — poll result-check + loading
//     marking modal tới khi scored).
// Wakii chưa có routing/route server cho progress (S1) → chạy state-machine trong
// 1 component; props onExit/onRestart = "previousUrlId/back" của doltech.
import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { ApiError, submitGradingJob } from '../api';
import type { FullRunnerExam } from './model';
import { DoingPage, createInitialDoingValue, type DoingValue } from '../progress/DoingPage';
import { StartCheckPage } from '../start-check/StartCheckPage';
import { ResultPollPage } from '../user-result/ResultPollPage';

type RunnerStage = 'start-check' | 'doing' | 'result';

export interface AiMockTestRunnerProps {
  exam: FullRunnerExam;
  /** Chu kỳ poll result-check khi chấm (ms) — truyền xuống ResultPollPage. */
  pollMs?: number;
  /** Về catalog đề (doltech handleBack → previousUrlId). */
  onExit: () => void;
  /** Làm lại đề từ đầu (attempt mới — doltech handleRedoTest → start-over). */
  onRestart?: () => void;
}

function describeError(err: unknown): string {
  if (err instanceof ApiError) return err.message;
  return 'Không kết nối được dịch vụ ai-grading.';
}

export function AiMockTestRunner({ exam, pollMs, onExit, onRestart }: AiMockTestRunnerProps) {
  const [stage, setStage] = useState<RunnerStage>('start-check');
  const [value, setValue] = useState<DoingValue>(() => createInitialDoingValue(exam));
  const [jobId, setJobId] = useState<string | null>(null);

  // Nộp bài — 202 + handle (§3.5). Writing gửi text bài làm; speaking gửi
  // audioRef key quy ước (S1 chưa có media-svc upload — mirror AiMockTestPage).
  const submitMutation = useMutation({
    mutationFn: submitGradingJob,
    onSuccess: (res) => {
      setJobId(res.jobId);
      setStage('result');
    },
  });

  const handleSubmit = (submitted: DoingValue) => {
    void submitMutation.mutate({
      attemptId: crypto.randomUUID(),
      kind: exam.skill,
      prompt: exam.question,
      ...(submitted.skill === 'writing'
        ? { text: submitted.answerText }
        : { audioRef: `attempt/${crypto.randomUUID()}/answer.webm` }),
    });
  };

  return (
    <section aria-label={`Full runner — ${exam.title}`}>
      {stage === 'start-check' && (
        <StartCheckPage
          exam={exam}
          onPassed={() => setStage('doing')}
          onBack={onExit}
        />
      )}

      {stage === 'doing' && (
        <DoingPage
          exam={exam}
          value={value}
          onChange={setValue}
          onSubmit={handleSubmit}
          onBack={onExit}
          submitting={submitMutation.isPending}
          submitError={submitMutation.isError ? describeError(submitMutation.error) : null}
        />
      )}

      {stage === 'result' && jobId && (
        <ResultPollPage
          jobId={jobId}
          exam={exam}
          answerText={value.skill === 'writing' ? value.answerText : undefined}
          audioUrl={value.skill === 'speaking' ? value.audioUrl : null}
          pollMs={pollMs}
          onBack={onExit}
          onRedo={onRestart}
        />
      )}
    </section>
  );
}
