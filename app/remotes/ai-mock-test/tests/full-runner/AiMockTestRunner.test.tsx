// FLOW COVERAGE (HOI-14) — wiring additive vào AiMockTestPage: catalog full-runner
// → start-check (writing skip) → doing → nộp (202 + jobId, payload đúng contract)
// → ResultPollPage. Luồng S1 gốc phải còn nguyên (4 đề cũ + nút "Bắt đầu" đầu tiên
// vẫn vào luồng exam cũ).
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AiMockTestPage } from '../../src/AiMockTestPage';
import * as api from '../../src/api';
import { MOCK_EXAMS } from '../../src/exams';
import { FULL_RUNNER_EXAMS } from '../../src/do-test/model';
import { createWrapper } from '../test-utils';
import { WRITING_DONE_JOB } from './helpers';

vi.mock('../../src/api', async () => {
  const actual = await vi.importActual<typeof api>('../../src/api');
  return {
    ...actual,
    fetchSpeechToken: vi.fn(),
    submitGradingJob: vi.fn(),
    fetchGradingJob: vi.fn(),
  };
});
const mockedApi = vi.mocked(api);

beforeEach(() => {
  vi.clearAllMocks();
  mockedApi.fetchSpeechToken.mockResolvedValue({ mode: 'fake', token: 'dev', expiresIn: 600 });
});
afterEach(() => vi.unstubAllGlobals());

describe('AiMockTestPage — wiring full-runner (additive)', () => {
  it('catalog S1 cũ + catalog full-runner cùng hiển thị ở trang start', () => {
    render(<AiMockTestPage />, { wrapper: createWrapper() });

    const legacy = screen.getByLabelText('Danh sách đề');
    for (const e of MOCK_EXAMS) {
      expect(within(legacy).getByText(e.title)).toBeInTheDocument();
    }
    const full = screen.getByLabelText('Danh sách đề full runner');
    for (const e of FULL_RUNNER_EXAMS) {
      expect(within(full).getByText(e.title)).toBeInTheDocument();
    }
  });

  it('writing full flow: bắt đầu → skip start-check → doing → nộp → poll → result', async () => {
    const user = userEvent.setup();
    mockedApi.submitGradingJob.mockResolvedValue({
      jobId: 'job-w',
      status: 'queued',
      provider: 'fake-writer',
    });
    let calls = 0;
    mockedApi.fetchGradingJob.mockImplementation(async () => {
      calls += 1;
      return calls <= 1
        ? { ...WRITING_DONE_JOB, status: 'queued', result: undefined }
        : WRITING_DONE_JOB;
    });

    render(<AiMockTestPage pollMs={20} />, { wrapper: createWrapper() });

    // Vào full-runner bằng đề writing đầu tiên
    const writingExam = FULL_RUNNER_EXAMS.find((e) => e.skill === 'writing')!;
    await user.click(
      screen.getByRole('button', { name: `Bắt đầu full runner ${writingExam.title}` }),
    );

    // WRITING → start-check SKIP (không màn micro), thẳng doing page
    expect(await screen.findByLabelText(`Làm bài — ${writingExam.title}`)).toBeInTheDocument();
    expect(screen.queryByText('Kiểm tra Microphone')).toBeNull();

    // Soạn bài đủ min 250 từ — user.keyboard 1 lần với chuỗi lớn (nhanh hơn type từng ký tự)
    const editor = screen.getByLabelText('Bài làm writing');
    await user.click(editor);
    const essay = Array.from({ length: 255 }, (_, i) => `w${i}`).join(' ');
    await user.keyboard(essay);
    expect(screen.getByText('255')).toBeInTheDocument();

    // Nộp → confirm modal → payload contract POST grading/jobs
    await user.click(screen.getByRole('button', { name: 'Nộp bài' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Nộp bài' }));

    expect(mockedApi.submitGradingJob).toHaveBeenCalledTimes(1);
    const payload = mockedApi.submitGradingJob.mock.calls[0][0];
    expect(payload.kind).toBe('writing');
    expect(payload.prompt).toBe(writingExam.question);
    expect(typeof payload.text).toBe('string');
    expect(payload.text!.trim().split(/\s+/).length).toBeGreaterThanOrEqual(writingExam.minWords);

    // Poll → loading modal → scored
    expect(await screen.findByText('Đang chấm bài...')).toBeInTheDocument();
    expect(
      await screen.findByText('Kết quả làm bài của bạn', {}, { timeout: 2000 }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Band 6.5')).toBeInTheDocument();
  });

  it('luồng S1 cũ không đổi: nút "Bắt đầu" đầu tiên vẫn vào màn exam cũ', async () => {
    const user = userEvent.setup();
    render(<AiMockTestPage />, { wrapper: createWrapper() });

    await user.click(screen.getAllByRole('button', { name: 'Bắt đầu' })[0]);

    // Màn exam S1: speech-token gate + recorder
    expect(
      await screen.findByText(/Speech-token sẵn sàng|Đang lấy speech-token/),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Ghi âm câu trả lời')).toBeInTheDocument();
  });
});
