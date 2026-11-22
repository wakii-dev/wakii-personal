// Shared helpers + fixtures cho HOI-14 full-runner contract tests (mirror pattern
// tests/AiMockTestPage.test.tsx: FakeMediaRecorder + stub env).
import type { GradingJob } from '../../src/api';
import type { FullRunnerSpeakingExam, FullRunnerWritingExam } from '../../src/do-test/model';

/** Fake MediaRecorder — stop() bắn ondataavailable + onstop đồng bộ. */
export class FakeMediaRecorder {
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

/** Stub media APIs cho jsdom. getUserMedia trả về mock để test điều khiển. */
export function stubRecorderEnv() {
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

export function teardownRecorderEnv() {
  vi.unstubAllGlobals();
  delete (navigator as { mediaDevices?: unknown }).mediaDevices;
}

/** Đề writing giới hạn từ nhỏ để test gọn (min 3 / max 10). */
export const SMALL_WRITING_EXAM: FullRunnerWritingExam = {
  skill: 'writing',
  type: 'WRITING_TASK_2',
  id: 'writing-small',
  title: 'Essay test nhỏ',
  level: 'B1',
  question: 'Do you agree? Give your opinion.',
  minWords: 3,
  maxWords: 10,
  description: 'test',
};

export const SPEAKING_EXAM: FullRunnerSpeakingExam = {
  skill: 'speaking',
  type: 'SPEAKING_PART_2',
  id: 'speaking-test',
  title: 'Speaking test',
  level: 'B1',
  question: 'Describe a place you like.',
  suggestion: 'where / what / why',
  durationSec: 60,
  description: 'test',
};

/** Fixture job writing done — result enriched (contract provider S2). */
export const WRITING_DONE_JOB: GradingJob = {
  id: 'job-w',
  attemptId: 'att-w',
  kind: 'writing',
  status: 'done',
  provider: 'fake-writer',
  createdAt: '2026-10-31T00:00:00Z',
  result: {
    score: 72,
    subscores: {},
    criteria: { GRA: 6, CC: 7, LR: 6.5, TA: 7 },
    comments: {
      TA: 'Bài viết trả lời đủ hai quan điểm.',
      CC: 'Một vài ý chưa liên kết tốt.',
      LR: 'Từ vựng khá nhưng lặp "good".',
      GRA: 'Câu phức còn thiếu chính xác.',
    },
    answerSuggestion: 'It is true that online education has become increasingly popular.',
    improvementSteps: [
      {
        title: 'Cải thiện luận điểm',
        description: 'Mở rộng ý chính mỗi đoạn',
        content: 'Mỗi body paragraph nên có topic sentence rõ ràng.',
      },
    ],
    vocabList: [
      {
        enWord: 'flexible',
        transcription: '/ˈfleksəbl/',
        viWords: ['linh hoạt'],
        example: 'Online learning is flexible.',
      },
    ],
  },
};

/** Fixture job speaking done — criteria chuẩn FC/LR/GRA/P. */
export const SPEAKING_DONE_JOB: GradingJob = {
  id: 'job-s',
  attemptId: 'att-s',
  kind: 'speaking',
  status: 'done',
  provider: 'fake-speaker',
  createdAt: '2026-10-31T00:00:00Z',
  result: {
    score: 68,
    subscores: {},
    criteria: { P: 6, GRA: 6, LR: 6.5, FC: 7 },
    comments: {
      FC: 'Nói tương đối trôi chảy, đôi chỗ ngập ngừng.',
      LR: 'Nên dùng từ nối phong phú hơn.',
    },
    answerSuggestion: 'I would like to talk about a quiet coffee shop near my house.',
    vocabList: [{ enWord: 'crowded', viWords: ['đông đúc'] }],
  },
};
