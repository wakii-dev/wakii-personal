// CONTRACT ResultPollPage (HOI-14) — poll "result-check" theo chu kỳ với loading
// marking modal cho tới khi scored:
//  - fixture poll sequence queued → queued → done: màn hình loading modal
//    ("Đang chấm bài..." + nút "Làm tiếp bài khác") → flip sang result band.
//  - poll tới failed → Result error + lỗi provider.
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as api from '../../src/api';
import { ResultPollPage } from '../../src/user-result/ResultPollPage';
import { createWrapper } from '../test-utils';
import {
  SMALL_WRITING_EXAM,
  SPEAKING_DONE_JOB,
  SPEAKING_EXAM,
  WRITING_DONE_JOB,
} from './helpers';

vi.mock('../../src/api', async () => {
  const actual = await vi.importActual<typeof api>('../../src/api');
  return { ...actual, fetchGradingJob: vi.fn() };
});
const mockedApi = vi.mocked(api);

const QUEUED = (id: string): api.GradingJob => ({
  id,
  attemptId: 'att',
  kind: 'writing',
  status: 'queued',
  createdAt: '2026-10-31T00:00:00Z',
});

beforeEach(() => vi.clearAllMocks());
afterEach(() => vi.unstubAllGlobals());

describe('ResultPollPage — poll loading → scored', () => {
  it('sequence queued, queued, done: loading marking modal → flip sang result (band + criteria)', async () => {
    let calls = 0;
    mockedApi.fetchGradingJob.mockImplementation(async () => {
      calls += 1;
      return calls <= 2 ? QUEUED('job-w') : WRITING_DONE_JOB;
    });

    render(
      <ResultPollPage
        jobId="job-w"
        exam={SMALL_WRITING_EXAM}
        answerText="my essay answer"
        pollMs={20}
        onBack={vi.fn()}
      />,
      { wrapper: createWrapper() },
    );

    // LOADING — modal port AIVirtualExamModalLoadingMarking (copy doltech)
    expect(await screen.findByText('Đang chấm bài...')).toBeInTheDocument();
    expect(screen.getByText(/hệ thống đang chấm điểm bài làm của bạn/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Làm tiếp bài khác' })).toBeInTheDocument();
    expect(screen.queryByText('Kết quả làm bài của bạn')).toBeNull();

    // SCORED — poll interval flip sang result: band + criteria + bài làm
    expect(await screen.findByText('Kết quả làm bài của bạn', {}, { timeout: 2000 })).toBeInTheDocument();
    expect(mockedApi.fetchGradingJob.mock.calls.length).toBeGreaterThanOrEqual(3);
    expect(screen.getByLabelText('Band 6.5')).toBeInTheDocument();
    expect(screen.getByText('Task Achievement')).toBeInTheDocument();
    expect(screen.getByText('Lexical Resource')).toBeInTheDocument();
    expect(screen.getByText(/my essay answer/i)).toBeInTheDocument();
  });

  it('speaking done → AiSpeakingResult (band + bản ghi + gợi ý)', async () => {
    let calls = 0;
    mockedApi.fetchGradingJob.mockImplementation(async () => {
      calls += 1;
      return calls <= 1 ? QUEUED('job-s') : SPEAKING_DONE_JOB;
    });

    render(
      <ResultPollPage
        jobId="job-s"
        exam={SPEAKING_EXAM}
        audioUrl="blob:mock-url"
        pollMs={20}
        onBack={vi.fn()}
      />,
      { wrapper: createWrapper() },
    );

    expect(await screen.findByText('Kết quả làm bài của bạn', {}, { timeout: 2000 })).toBeInTheDocument();
    expect(screen.getByLabelText('Band 6')).toBeInTheDocument();
    expect(screen.getByLabelText('Bản ghi của bạn')).toBeInTheDocument();
    expect(screen.getByText(/quiet coffee shop/i)).toBeInTheDocument();
  });

  it('poll tới failed → Result error + lỗi provider nguyên văn + nút làm lại', async () => {
    mockedApi.fetchGradingJob.mockResolvedValue({
      ...QUEUED('job-f'),
      status: 'failed',
      error: 'provider timeout after 30s',
    });

    render(
      <ResultPollPage
        jobId="job-f"
        exam={SMALL_WRITING_EXAM}
        answerText="x"
        pollMs={20}
        onBack={vi.fn()}
        onRedo={vi.fn()}
      />,
      { wrapper: createWrapper() },
    );

    expect(await screen.findByText('Chấm điểm thất bại')).toBeInTheDocument();
    expect(screen.getByText('provider timeout after 30s')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Làm lại bài' })).toBeInTheDocument();
  });

  it('loading modal — "Làm tiếp bài khác" gọi onBack', async () => {
    const user = userEvent.setup();
    mockedApi.fetchGradingJob.mockResolvedValue(QUEUED('job-q'));
    const onBack = vi.fn();

    render(
      <ResultPollPage
        jobId="job-q"
        exam={SMALL_WRITING_EXAM}
        answerText="x"
        pollMs={20_000}
        onBack={onBack}
      />,
      { wrapper: createWrapper() },
    );

    await user.click(await screen.findByRole('button', { name: 'Làm tiếp bài khác' }));
    expect(onBack).toHaveBeenCalledTimes(1);
  });
});
