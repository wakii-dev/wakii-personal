import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TestFlowPage } from '../src/pages/TestFlowPage';
import { saveExamDraft } from '../src/components/exam/examDraft';
import { ExpiredPage } from '../src/components/exam-flow/ExpiredPage';
import { FinishedPage } from '../src/components/exam-flow/FinishedPage';
import { PreparationPage } from '../src/components/exam-flow/PreparationPage';
import { SubmittedPage } from '../src/components/exam-flow/SubmittedPage';
import type { ExamAttempt, ExamForm, ExamQuestion } from '../src/exam-api';

// WEAVER exam-flow — state machine quanh bài thi (port doltech DoEntranceTest):
// INTRODUCTION → INTRO_QUESTION → QUESTION (ExamRunner delegate) → FINISH →
// SUBMITTED; guard IN_PROGRESS khi có draft. Mock fetch tầng fetch như
// exam.test.tsx (contract exams.yaml, mock fixture student view).

const FORM_ID = 'form-flow-001';
const ATTEMPT_ID = 'a0000000-0000-4000-8000-flow00000001';

function choice(uuid: string, key: string, text: string): ExamQuestion {
  return {
    uuid,
    type: 'QuestionTypeEnum.SINGLE_ANSWER',
    semantic: 'single-choice',
    rendererId: 'single-choice',
    scorerKind: 'exact',
    options: [
      { key: 'a', content: text },
      { key: 'b', content: `Sai — ${text}` },
    ],
  };
}

/** Reading trước Listening — durationSec 1200 → 600s (10 phút) mỗi section. */
const FORM: ExamForm = {
  id: FORM_ID,
  title: 'IELTS Mock — flow mini',
  vertical: 'ielts',
  level: 'B1',
  durationSec: 1200,
  questionCount: 3,
  mockAttemptId: ATTEMPT_ID,
  sections: [
    {
      id: 'sec-reading',
      title: 'Reading — remote work',
      questions: [choice('q1', 'a', 'Đáp án đúng 1'), choice('q2', 'a', 'Đáp án đúng 2')],
    },
    {
      id: 'sec-listening',
      title: 'Listening — section 1',
      questions: [choice('q3', 'a', 'Đáp án đúng 3')],
    },
  ],
};

/** Listening đứng đầu — exercise device-check listening trước QUESTION. */
const FORM_LISTENING_FIRST: ExamForm = {
  ...FORM,
  id: 'form-flow-002',
  mockAttemptId: 'a0000000-0000-4000-8000-flow00000002',
  sections: [
    {
      id: 'sec-listening',
      title: 'Listening — part A',
      questions: [choice('l1', 'a', 'Đáp án listening')],
    },
    {
      id: 'sec-reading',
      title: 'Reading — part B',
      questions: [choice('r1', 'a', 'Đáp án reading')],
    },
  ],
};

function attempt(formId: string, status: ExamAttempt['status']): ExamAttempt {
  return {
    attemptId: ATTEMPT_ID,
    formId,
    userId: 'u1',
    status,
    submissionId: status === 'open' ? null : 'sub-flow',
    submittedAt: status === 'open' ? null : '2026-10-29T10:00:00.000Z',
    scoredAt: null,
    result: null,
  };
}

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

/** Stub fetch — attempt GET trả theo attemptStatus (stateful cho flip sau submit). */
function stubFetch(form: ExamForm, attemptStatus: ExamAttempt['status'], opts?: { flipAfterSubmit?: boolean }) {
  let submitted = false;
  return vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? 'GET';
    if (method === 'GET' && url.includes('/api/exams/v1/forms/')) {
      return Promise.resolve(jsonResponse(200, form));
    }
    if (method === 'POST' && url.includes('/submit')) {
      submitted = true;
      return Promise.resolve(jsonResponse(202, attempt(form.id, 'pending')));
    }
    if (method === 'GET' && url.includes('/api/exams/v1/attempts/')) {
      const status = opts?.flipAfterSubmit && submitted ? 'pending' : attemptStatus;
      return Promise.resolve(jsonResponse(200, attempt(form.id, status)));
    }
    return Promise.resolve(jsonResponse(404, { error: { code: 'NOT_FOUND', message: url } }));
  });
}

function renderFlow(form: ExamForm = FORM, initialEntry = `/test/${form.id}`) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <Routes>
          <Route path="/test/:id" element={<TestFlowPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  vi.unstubAllGlobals();
});

describe('TestFlowPage — INTRODUCTION (port IntroductionPage)', () => {
  it('lời chào + info cards từng part + nút Bắt đầu', async () => {
    vi.stubGlobal('fetch', stubFetch(FORM, 'open'));
    renderFlow();

    // Lời chào (port "👋 Chào mừng … đến bài kiểm tra {program} …")
    expect(
      await screen.findByText(/Chào mừng Học viên đến bài kiểm tra IELTS Mock — flow mini/),
    ).toBeInTheDocument();
    expect(screen.getByText('Trong bài test này, bạn sẽ lần lượt làm các phần sau')).toBeInTheDocument();

    // Card part 1 Reading: số câu + đoạn văn + thời lượng; part 2 Listening
    expect(screen.getByText('1. Reading')).toBeInTheDocument();
    expect(screen.getByText('2. Listening')).toBeInTheDocument();
    expect(screen.getByText('2 câu hỏi')).toBeInTheDocument();
    expect(screen.getByText('1 đoạn văn')).toBeInTheDocument();
    expect(screen.getAllByText('10 phút').length).toBe(2);
    expect(screen.getByRole('button', { name: /Bắt đầu/ })).toBeInTheDocument();
  });

  it('INTRODUCTION → INTRO_QUESTION (checklist) → QUESTION delegate ExamRunner', async () => {
    const user = userEvent.setup();
    vi.stubGlobal('fetch', stubFetch(FORM, 'open'));
    renderFlow();

    await screen.findByText('1. Reading');
    await user.click(screen.getByRole('button', { name: /Bắt đầu/ }));

    // Checklist intro-question (port IntroQuestionLayout + UserGuideInfo)
    expect(screen.getByText('Hướng dẫn làm bài')).toBeInTheDocument();
    expect(screen.getByText('Thông tin bài test')).toBeInTheDocument();
    expect(screen.getByText('Trả lời tất cả câu hỏi')).toBeInTheDocument();
    expect(
      screen.getByText('Có tất cả 2 câu hỏi và 1 đoạn văn trong bài test này'),
    ).toBeInTheDocument();
    expect(screen.getByText('Bạn chỉ được phép làm bài trong thời gian quy định')).toBeInTheDocument();

    // Bắt đầu phần → QUESTION (reading đi thẳng, không device check)
    await user.click(screen.getByRole('button', { name: /Bắt đầu/ }));
    const startDialog = await screen.findByRole('dialog', { name: 'Bắt đầu' }); // ContinueModal runner
    await user.click(within(startDialog).getByRole('button', { name: 'Start' }));

    // ExamRunner top bar — delegation nguyên bản
    expect(screen.getByText(FORM.title)).toBeInTheDocument();
    expect(screen.getByText(/Passage 1 · Reading — remote work/)).toBeInTheDocument();
  });
});

describe('TestFlowPage — submit → FINISH (port FinishedTestPage)', () => {
  it('làm bài + nộp → attempt pending → màn đang chấm', async () => {
    const user = userEvent.setup();
    vi.stubGlobal('fetch', stubFetch(FORM, 'open', { flipAfterSubmit: true }));
    renderFlow();

    // Qua 2 màn chuẩn bị
    await screen.findByText('1. Reading');
    await user.click(screen.getByRole('button', { name: /Bắt đầu/ }));
    await user.click(screen.getByRole('button', { name: /Bắt đầu/ }));
    const startDialog = await screen.findByRole('dialog', { name: 'Bắt đầu' });
    await user.click(within(startDialog).getByRole('button', { name: 'Start' }));

    // Trả lời 3 câu single-choice rồi nộp
    await user.click(screen.getByRole('radio', { name: 'Đáp án đúng 1' }));
    await user.click(screen.getByRole('button', { name: 'Tiếp theo: Câu sau' }));
    await user.click(screen.getByRole('radio', { name: 'Đáp án đúng 2' }));
    await user.click(screen.getByRole('button', { name: 'Tiếp theo: Section 2' }));
    await user.click(screen.getByRole('radio', { name: 'Đáp án đúng 3' }));
    await user.click(screen.getByRole('button', { name: 'Nộp bài' }));
    const dialog = await screen.findByRole('dialog', { name: 'Nộp bài?' });
    await user.click(within(dialog).getByRole('button', { name: 'Nộp bài' }));

    // 202 → poll flip pending → FINISH (port FinishedTestPage copy)
    expect(await screen.findByText('Bạn đã hoàn thành bài test !!!')).toBeInTheDocument();
    expect(
      screen.getByText('Bài thi đang được chấm và sớm gửi lại kết quả cho bạn'),
    ).toBeInTheDocument();
    // Flow snapshot đã dọn (terminal)
    expect(window.localStorage.getItem(`wakii-exam-flow-${FORM_ID}`)).toBeNull();
  });

  it('vào thẳng khi attempt đã pending từ phiên trước', async () => {
    vi.stubGlobal('fetch', stubFetch(FORM, 'pending'));
    renderFlow();
    expect(await screen.findByText('Bạn đã hoàn thành bài test !!!')).toBeInTheDocument();
  });
});

describe('TestFlowPage — SUBMITTED (port SubmittedTestPage)', () => {
  it('attempt scored → chúc mừng + kênh liên hệ', async () => {
    vi.stubGlobal('fetch', stubFetch(FORM, 'scored'));
    renderFlow();
    expect(
      await screen.findByText('Chúc mừng bạn đã hoàn thành bài test ielts đầu vào!'),
    ).toBeInTheDocument();
    const messenger = screen.getByRole('link', { name: /m\.me\/dolenglish\.ieltsdinhluc/ });
    expect(messenger).toHaveAttribute('href', 'https://m.me/dolenglish.ieltsdinhluc');
    const hotline = screen.getByRole('link', { name: /1800 96 96 39/ });
    expect(hotline).toHaveAttribute('href', 'tel:1800969639');
  });
});

describe('TestFlowPage — IN_PROGRESS resume (port InprogressTestPage)', () => {
  it('có draft → màn tiếp tục + thời gian còn lại → QUESTION giữ nguyên draft', async () => {
    const user = userEvent.setup();
    vi.stubGlobal('fetch', stubFetch(FORM, 'open'));
    saveExamDraft({
      formId: FORM_ID,
      answers: { q1: ['a'] },
      flags: {},
      sectionIndex: 0,
      questionIndex: 1,
      remainingBySection: { 'sec-reading': 300 },
      savedAt: Date.now(),
    });
    renderFlow();

    // Tiêu đề + câu thoại port InprogressTestPage (heading và nút trùng chữ —
    // assert qua đoạn văn định danh; <b>Reading</b> tách node riêng)
    expect(await screen.findByText(/thoát ra giữa chừng trong lúc làm bài/)).toBeInTheDocument();
    expect(screen.getByText('Reading')).toBeInTheDocument(); // <b>skill</b> trong câu thoại
    expect(screen.getByText(/Thời gian còn lại: 05:00s/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Tiếp tục làm bài' }));

    // QUESTION — ExamRunner resume modal (draft vẫn còn → mode resume)
    const resumeDialog = await screen.findByRole('dialog', { name: 'Tiếp tục làm bài' });
    expect(resumeDialog).toBeInTheDocument();
    await user.click(within(resumeDialog).getByRole('button', { name: 'Làm tiếp' }));
    await waitFor(() => expect(screen.getByText(FORM.title)).toBeInTheDocument());
  });
});

describe('TestFlowPage — device check listening (port ListeningPreparation)', () => {
  it('part listening: guide → kiểm tra thiết bị nghe → QUESTION', async () => {
    const user = userEvent.setup();
    vi.stubGlobal('fetch', stubFetch(FORM_LISTENING_FIRST, 'open'));
    renderFlow(FORM_LISTENING_FIRST);

    await screen.findByText('1. Listening');
    await user.click(screen.getByRole('button', { name: /Bắt đầu/ }));

    // Guide listening — copy đặc trưng (chỉ nghe 1 lần, không replay)
    expect(
      screen.getByText('Bạn chỉ được nghe một lần, và không được pause, replay bài nghe'),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Bắt đầu/ }));

    // Device check — port ListeningPreparation
    expect(screen.getByText('Kiểm tra thiết bị nghe')).toBeInTheDocument();
    expect(screen.getByText('Thử phát âm thanh bên dưới để kiểm tra thiết bị nghe của bạn.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Nhấn để nghe' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Tiếp Tục/ }));

    // QUESTION — runner
    const startDialog = await screen.findByRole('dialog', { name: 'Bắt đầu' });
    await user.click(within(startDialog).getByRole('button', { name: 'Start' }));
    expect(screen.getByText(FORM_LISTENING_FIRST.title)).toBeInTheDocument();
  });
});

describe('Trạng thái phụ — render trực tiếp', () => {
  it('PreparationPage device speaking — kiểm tra Microphone (port SpeakingPreparation)', () => {
    render(
      <PreparationPage
        part={{ skill: 'speaking', name: 'Speaking', questionCount: 2, sectionCount: 1, durationSec: 600 }}
        phase="device"
        onStart={() => {}}
      />,
    );
    expect(screen.getByText('Kiểm tra Microphone')).toBeInTheDocument();
    expect(
      screen.getByText('Nhấn ghi âm và nói bất kì từ gì để kiểm tra Microphone của bạn.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Tiếp Tục/ })).toBeInTheDocument();
  });

  it('ExpiredPage — copy + giờ hết hạn (port ExpiredTestPage)', () => {
    render(<ExpiredPage expiredDate="2026-10-29T09:00:00+07:00" />);
    expect(screen.getByText('Bài test đã hết hạn')).toBeInTheDocument();
    expect(screen.getByText(/hết hạn vào lúc/, { exact: false })).toBeInTheDocument();
  });

  it('FinishedPage/SubmittedPage render không crash (ảnh CDN doltech)', () => {
    const { container, unmount } = render(
      <>
        <FinishedPage />
        <SubmittedPage program="ielts" />
      </>,
    );
    // img alt="" (decorative, port doltech) → không có role img — đếm qua DOM
    expect(container.querySelectorAll('img')).toHaveLength(2);
    unmount();
  });
});
