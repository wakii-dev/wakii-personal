// Component tests luồng S1 — mock api layer + MediaRecorder/getUserMedia:
// start (chọn đề) → exam (speech-token gate + ghi âm) → submit (202 + jobId) →
// result (poll queued → done|failed). jsdom mặc định thiếu media APIs → case
// "không hỗ trợ" không stub gì (guard của useSpeechRecorder phải khoá nút ghi).
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AiMockTestPage } from '../src/AiMockTestPage';
import * as api from '../src/api';
import { MOCK_EXAMS } from '../src/exams';
import { createWrapper } from './test-utils';

vi.mock('../src/api', async () => {
  const actual = await vi.importActual<typeof api>('../src/api');
  return {
    ...actual,
    fetchSpeechToken: vi.fn(),
    submitGradingJob: vi.fn(),
    fetchGradingJob: vi.fn(),
  };
});
const mockedApi = vi.mocked(api);

const QUEUED_JOB: api.GradingJob = {
  id: 'job-1',
  attemptId: 'attempt-1',
  kind: 'speaking',
  status: 'queued',
  createdAt: '2026-10-30T00:00:00Z',
};
const DONE_JOB: api.GradingJob = {
  ...QUEUED_JOB,
  status: 'done',
  provider: 'fake',
  result: { score: 78, subscores: { accuracy: 70, fluency: 80, coherence: 75 } },
};

/** Fake MediaRecorder — stop() bắn ondataavailable + onstop đồng bộ (blob có dữ liệu). */
class FakeMediaRecorder {
  static instances: FakeMediaRecorder[] = [];
  state = 'inactive';
  mimeType = 'audio/webm';
  ondataavailable: ((e: { data: Blob }) => void) | null = null;
  onstop: (() => void) | null = null;
  constructor(public stream: unknown) {
    FakeMediaRecorder.instances.push(this);
  }
  start() {
    this.state = 'recording';
  }
  stop() {
    this.state = 'inactive';
    this.ondataavailable?.({ data: new Blob(['fake-audio-bytes'], { type: 'audio/webm' }) });
    this.onstop?.();
  }
}

/** Stub đủ media APIs để luồng ghi âm chạy thật trong jsdom. Trả về mock getUserMedia. */
function stubRecorderEnv() {
  const getUserMedia = vi.fn().mockResolvedValue({ getTracks: () => [{ stop: vi.fn() }] });
  Object.defineProperty(navigator, 'mediaDevices', { value: { getUserMedia }, configurable: true });
  vi.stubGlobal('MediaRecorder', FakeMediaRecorder);
  Object.defineProperty(URL, 'createObjectURL', {
    value: vi.fn(() => 'blob:mock-url'),
    configurable: true,
  });
  Object.defineProperty(URL, 'revokeObjectURL', { value: vi.fn(), configurable: true });
  return getUserMedia;
}

/** Đi từ trang start tới exam + ghi xong bản ghi (stub env phải gọi TRƯỚC render). */
async function recordAnswer(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getAllByRole('button', { name: 'Bắt đầu' })[0]);
  // speech-token gate — token OK mới bật ghi âm
  expect(await screen.findByText(/Speech-token sẵn sàng/)).toBeInTheDocument();
  await user.click(await screen.findByRole('button', { name: 'Bắt đầu ghi âm' }));
  await user.click(await screen.findByRole('button', { name: 'Dừng ghi âm' }));
  await screen.findByText(/Đã ghi xong/);
}

beforeEach(() => {
  vi.clearAllMocks();
  mockedApi.fetchSpeechToken.mockResolvedValue({
    mode: 'fake',
    token: 'dev-token',
    expiresIn: 600,
    note: 'AZURE_SPEECH_KEY chưa có — token dev',
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  delete (navigator as { mediaDevices?: unknown }).mediaDevices;
});

describe('AiMockTestPage — start', () => {
  it('render tiêu đề + Steps + đủ 4 đề (tên + level + thời lượng)', () => {
    render(<AiMockTestPage />, { wrapper: createWrapper() });
    expect(screen.getByRole('heading', { name: 'AI Mock Test' })).toBeInTheDocument();
    expect(screen.getByText('Chọn đề')).toBeInTheDocument();
    const list = screen.getByLabelText('Danh sách đề');
    for (const exam of MOCK_EXAMS) {
      expect(within(list).getByText(exam.title)).toBeInTheDocument();
      expect(within(list).getByText(exam.level)).toBeInTheDocument();
    }
    expect(within(list).getAllByRole('button', { name: 'Bắt đầu' })).toHaveLength(MOCK_EXAMS.length);
  });
});

describe('AiMockTestPage — luồng ghi âm + nộp bài + poll kết quả', () => {
  it('full flow: chọn đề → token → ghi âm → nộp (payload đúng contract) → poll tới done', async () => {
    const user = userEvent.setup();
    stubRecorderEnv();
    mockedApi.submitGradingJob.mockResolvedValue({ jobId: 'job-1', status: 'queued', provider: 'fake' });
    let jobCalls = 0;
    mockedApi.fetchGradingJob.mockImplementation(async () => {
      jobCalls += 1;
      return jobCalls <= 2 ? QUEUED_JOB : DONE_JOB;
    });

    render(<AiMockTestPage pollMs={20} />, { wrapper: createWrapper() });

    await recordAnswer(user);

    // Đề bài hiển thị nguyên văn prompt (gửi thẳng provider khi nộp)
    expect(screen.getByText(/Introduce yourself/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Nộp bài' }));

    // Payload khớp contract POST /ai/v1/grading/jobs — kind/prompt/audioRef quy ước attempt
    expect(mockedApi.submitGradingJob).toHaveBeenCalledTimes(1);
    const payload = mockedApi.submitGradingJob.mock.calls[0][0];
    expect(payload.kind).toBe('speaking');
    expect(payload.prompt).toContain('Introduce yourself');
    expect(payload.attemptId).toBeTruthy();
    expect(payload.audioRef).toBe(`attempt/${payload.attemptId}/answer.webm`);

    // Result stage — poll tối thiểu 2 lần queued rồi done → score + subscores tiếng Việt
    expect(await screen.findByText('Đã chấm xong')).toBeInTheDocument();
    expect(mockedApi.fetchGradingJob.mock.calls.length).toBeGreaterThanOrEqual(3);
    expect(screen.getByText('Tổng điểm')).toBeInTheDocument();
    expect(screen.getByText('78')).toBeInTheDocument();
    expect(screen.getByText('Độ chính xác')).toBeInTheDocument();
    expect(screen.getByText('Trôi chảy')).toBeInTheDocument();
    expect(screen.getByText('Mạch lạc')).toBeInTheDocument();
    expect(screen.getByText('fake')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Làm lại đề này' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Đổi đề' })).toBeInTheDocument();
  });

  it('job failed → Result error + lỗi provider nguyên văn + nút thử lại', async () => {
    const user = userEvent.setup();
    stubRecorderEnv();
    mockedApi.submitGradingJob.mockResolvedValue({ jobId: 'job-f', status: 'queued', provider: 'fake' });
    mockedApi.fetchGradingJob.mockResolvedValue({
      ...QUEUED_JOB,
      id: 'job-f',
      status: 'failed',
      error: 'provider timeout after 30s',
    });

    render(<AiMockTestPage pollMs={20} />, { wrapper: createWrapper() });
    await recordAnswer(user);
    await user.click(screen.getByRole('button', { name: 'Nộp bài' }));

    expect(await screen.findByText('Chấm điểm thất bại')).toBeInTheDocument();
    expect(screen.getByText('provider timeout after 30s')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Thử chấm lại' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Đổi đề' })).toBeInTheDocument();
  });

  it('POST nộp bài lỗi (envelope) → Alert trên trang làm bài, KHÔNG nhảy result', async () => {
    const user = userEvent.setup();
    stubRecorderEnv();
    mockedApi.submitGradingJob.mockRejectedValue(
      new api.ApiError(503, {
        error: { code: 'UNAVAILABLE', message: 'ai-grading-svc đang bận', requestId: 'r9', details: null },
      }),
    );

    render(<AiMockTestPage />, { wrapper: createWrapper() });
    await recordAnswer(user);
    await user.click(screen.getByRole('button', { name: 'Nộp bài' }));

    expect(await screen.findByText(/Nộp bài thất bại: ai-grading-svc đang bận/)).toBeInTheDocument();
    expect(screen.getByLabelText('Làm bài — Giới thiệu bản thân')).toBeInTheDocument();
    expect(mockedApi.fetchGradingJob).not.toHaveBeenCalled();
  });

  it('“Đổi đề” từ exam → về trang start, poll/token không chạy thêm', async () => {
    const user = userEvent.setup();
    stubRecorderEnv();
    render(<AiMockTestPage />, { wrapper: createWrapper() });
    await recordAnswer(user);

    await user.click(screen.getByRole('button', { name: 'Đổi đề' }));

    expect(screen.getByLabelText('Danh sách đề')).toBeInTheDocument();
    expect(mockedApi.submitGradingJob).not.toHaveBeenCalled();
    expect(mockedApi.fetchGradingJob).not.toHaveBeenCalled();
  });
});

describe('AiMockTestPage — môi trường không hỗ trợ ghi âm', () => {
  it('jsdom thiếu media APIs → cảnh báo + khoá nút ghi (token vẫn fetch)', async () => {
    const user = userEvent.setup();
    // KHÔNG stubRecorderEnv — navigator.mediaDevices/MediaRecorder vắng như jsdom thật
    render(<AiMockTestPage />, { wrapper: createWrapper() });
    await user.click(screen.getAllByRole('button', { name: 'Bắt đầu' })[0]);

    expect(
      await screen.findByText(/Trình duyệt không hỗ trợ ghi âm/),
    ).toBeInTheDocument();
    // Không hỗ trợ → panel CHỈ có Alert, không render nút ghi (khoá hoàn toàn thay vì nút chết)
    expect(screen.queryByRole('button', { name: 'Bắt đầu ghi âm' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Nộp bài' })).toBeDisabled();
    expect(mockedApi.fetchSpeechToken).toHaveBeenCalledTimes(1);
  });
});
