import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ExamPage } from '../src/pages/ExamPage';
import { saveExamDraft } from '../src/components/exam/examDraft';
import type { ExamAttempt, ExamForm } from '../src/exam-api';

// T4 student flow + WEAVER exam runner (doltech student-do-test port):
// ContinueModal start → làm bài theo câu (palette + prev/next) → nộp (202 +
// handle) → poll attempt → kết quả. Mock fetch TẦNG fetch (timeoutFetch bind
// lazy); fixture mirror mock data T3 (student view — server-only fields strip).

const FORM_ID = 'form-ielts-mock-001';
const ATTEMPT_ID = 'a0000000-0000-4000-8000-fiec00100000';

const FORM: ExamForm = {
  id: FORM_ID,
  title: 'IELTS Mock — Reading & Speaking mini',
  vertical: 'ielts',
  level: 'B1',
  durationSec: 1200,
  questionCount: 5,
  mockAttemptId: ATTEMPT_ID,
  sections: [
    {
      id: 'sec-reading',
      title: 'Reading — gadgets & remote work',
      questions: [
        {
          uuid: '11111111-1111-4111-8111-000000000001',
          type: 'QuestionTypeEnum.SINGLE_ANSWER',
          semantic: 'single-choice',
          rendererId: 'single-choice',
          scorerKind: 'exact',
          options: [
            { key: 'a', content: 'It saves commuting time' },
            { key: 'b', content: 'It always increases salary' },
            { key: 'c', content: 'It removes the need for managers' },
          ],
        },
        {
          uuid: '11111111-1111-4111-8111-000000000002',
          type: 'QuestionTypeEnum.MULTIPLE_ANSWER',
          semantic: 'multi-choice',
          rendererId: 'multi-choice',
          scorerKind: 'exact-set',
          options: [
            { key: 'a', content: 'Video calls' },
            { key: 'b', content: 'Shared documents' },
            { key: 'c', content: 'Paper timesheets' },
            { key: 'd', content: 'Chat channels' },
          ],
        },
        {
          uuid: '11111111-1111-4111-8111-000000000003',
          type: 'QuestionTypeEnum.TFN_ANSWER',
          semantic: 'three-way',
          rendererId: 'three-way',
          scorerKind: 'exact',
          preset: 'true-false-not-given',
          statements: [
            { id: 'st-1', text: 'The survey covered more than a thousand employees.' },
            { id: 'st-2', text: 'Every company in the survey allows remote work.' },
          ],
        },
        {
          uuid: '11111111-1111-4111-8111-000000000004',
          type: 'ExerciseQuestionTypeEnum.COMPLETION_SENTENCE_GAP_FILL',
          semantic: 'text-blank',
          rendererId: 'text-blank',
          scorerKind: 'normalized-compare',
          editorValue: [
            {
              type: 'paragraph',
              children: [
                { text: 'Remote teams rely on async ' },
                { blank: 'b1' },
                { text: ' to stay aligned.' },
              ],
            },
          ],
          blanks: [{ id: 'b1', no: 1 }],
        },
      ],
    },
    {
      id: 'sec-speaking',
      title: 'Speaking — Part 1',
      questions: [
        {
          uuid: '11111111-1111-4111-8111-000000000005',
          type: 'ExerciseQuestionTypeEnum.CONVERSATION',
          semantic: 'record-audio',
          rendererId: 'record-audio',
          scorerKind: 'ai-grading',
          promptRef: 'Introduce yourself: your name, your job or studies, and two of your hobbies.',
          minDurationSec: 30,
          maxDurationSec: 60,
        },
      ],
    },
  ],
};

const Q1 = FORM.sections[0]!.questions[0]!;
const Q2 = FORM.sections[0]!.questions[1]!;
const Q3 = FORM.sections[0]!.questions[2]!;
const Q4 = FORM.sections[0]!.questions[3]!;
const Q5 = FORM.sections[1]!.questions[0]!;

/** Attempt scored — q1 đúng, q2 sai (nộp thiếu), q3/q4 đúng, q5 (AI mock) pending điểm. */
function scoredAttempt(): ExamAttempt {
  return {
    attemptId: ATTEMPT_ID,
    formId: FORM_ID,
    userId: 'u1',
    status: 'scored',
    submissionId: 'sub-0001',
    submittedAt: '2026-10-30T10:00:00.000Z',
    scoredAt: '2026-10-30T10:00:03.000Z',
    result: {
      rawScore: 4,
      maxScore: 5,
      aiPending: false,
      perQuestion: [
        { questionUuid: Q1.uuid, semantic: 'single-choice', scorerKind: 'exact', score: 1, maxScore: 1, correct: true },
        { questionUuid: Q2.uuid, semantic: 'multi-choice', scorerKind: 'exact-set', score: 0, maxScore: 1, correct: false },
        { questionUuid: Q3.uuid, semantic: 'three-way', scorerKind: 'exact', score: 1, maxScore: 1, correct: true },
        { questionUuid: Q4.uuid, semantic: 'text-blank', scorerKind: 'normalized-compare', score: 1, maxScore: 1, correct: true },
        { questionUuid: Q5.uuid, semantic: 'record-audio', scorerKind: 'ai-grading', score: null, maxScore: 1, correct: null },
      ],
    },
  };
}

function openAttempt(): ExamAttempt {
  return {
    attemptId: ATTEMPT_ID,
    formId: FORM_ID,
    userId: 'u1',
    status: 'open',
    submissionId: null,
    submittedAt: null,
    scoredAt: null,
    result: null,
  };
}

function pendingAttempt(): ExamAttempt {
  return { ...openAttempt(), status: 'pending', submissionId: 'sub-0002', submittedAt: '2026-10-30T10:00:00.000Z' };
}

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

function envelope(status: number, code: string, message: string): Response {
  return jsonResponse(status, { error: { code, message, requestId: null, details: null } });
}

interface Call {
  url: string;
  method: string;
  body: unknown;
}

/** Stub fetch ghi log call — handler trả Response theo (method, url, body, lượt gọi). */
function stubFetch(handler: (call: Call, nth: number) => Response): Call[] {
  const calls: Call[] = [];
  const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
    const call: Call = {
      url: String(input),
      method: init?.method ?? 'GET',
      body: init?.body ? JSON.parse(String(init.body)) : null,
    };
    calls.push(call);
    return Promise.resolve(handler(call, calls.length));
  });
  vi.stubGlobal('fetch', fetchMock);
  return calls;
}

/** Stub chuẩn: form + attempt open (lượt đầu) → scored, submit 202. */
function stubHappyPath(calls: Call[], opts?: { submitStatus?: number }) {
  return stubFetch((call, nth) => {
    if (call.method === 'GET' && call.url.includes('/api/exams/v1/forms/')) return jsonResponse(200, FORM);
    if (call.method === 'POST' && call.url.includes('/submit')) {
      return opts?.submitStatus === 409
        ? envelope(409, 'CONFLICT', 'attempt already closed with a different idempotency key')
        : jsonResponse(202, pendingAttempt());
    }
    if (call.method === 'GET' && call.url.includes('/api/exams/v1/attempts/')) {
      return nth > 2 ? jsonResponse(200, scoredAttempt()) : jsonResponse(200, openAttempt());
    }
    return envelope(404, 'NOT_FOUND', `no route ${call.url}`);
  });
}

function renderExam() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[`/exam/${FORM_ID}`]}>
        <Routes>
          <Route path="/exam/:id" element={<ExamPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

/** Vào bài: chờ form → ContinueModal "Bắt đầu" → Start. */
async function startExam(user: ReturnType<typeof userEvent.setup>) {
  const startDialog = await screen.findByRole('dialog', { name: 'Bắt đầu' });
  await user.click(within(startDialog).getByRole('button', { name: 'Start' }));
}

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  vi.unstubAllGlobals();
});

describe('ExamPage /exam/:id — exam runner (WEAVER port doltech)', () => {
  it('hiện runner sau khi Start: topbar + 2-pane reading + palette + chip hiện tại', async () => {
    const user = userEvent.setup();
    stubHappyPath([]);
    renderExam();

    // Trước Start: modal chặn (doltech ContinueOrStartover "Bắt đầu")
    expect(await screen.findByRole('dialog', { name: 'Bắt đầu' })).toBeInTheDocument();
    expect(screen.getByText('Bấm vào start khi bạn đã sẵn sàng')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Start' }));

    // Top bar: headline đề + subtitle section + timer MM:SSs (countdown reading,
    // 1200s/2 section = 600s — chấp nhận trôi 1s trong lúc test chạy)
    expect(screen.getByText(FORM.title)).toBeInTheDocument();
    expect(screen.getByText('Passage 1 · Reading — gadgets & remote work')).toBeInTheDocument();
    expect(screen.getByText(/^(10:00|09:59)s$/)).toBeInTheDocument();

    // 2-pane reading: passage pane (sidebar trái) + câu 1
    expect(document.getElementById('sidebar-left')).toBeInTheDocument();
    expect(document.getElementById('body-container')).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'It saves commuting time' })).toBeInTheDocument();

    // Bottom nav: label section + đếm đã làm + chip hiện tại ("Passage 1" có
    // ở cả label bottomnav lẫn panel palette đóng kèm — dùng getAllByText)
    expect(screen.getAllByText('Passage 1').length).toBeGreaterThan(0);
    expect(screen.getByText('Đã làm 0 / 4')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Câu 1' })).toHaveAttribute('aria-current', 'true');
  });

  it('trả lời từng câu qua next → submit POST đúng contract shapes → scored → result', async () => {
    const user = userEvent.setup();
    const calls = stubHappyPath([]);
    renderExam();
    await startExam(user);

    // Câu 1 — single-choice
    await screen.findByRole('radio', { name: 'It saves commuting time' });
    await user.click(screen.getByRole('radio', { name: 'It saves commuting time' }));
    expect(screen.getByRole('button', { name: 'Câu 1 (đã trả lời)' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Tiếp theo: Câu sau' }));
    // Câu 2 — multi-choice: a + b + d
    await user.click(screen.getByRole('checkbox', { name: 'Video calls' }));
    await user.click(screen.getByRole('checkbox', { name: 'Shared documents' }));
    await user.click(screen.getByRole('checkbox', { name: 'Chat channels' }));

    await user.click(screen.getByRole('button', { name: 'Tiếp theo: Câu sau' }));
    // Câu 3 — three-way (renderer preset true-false-not-given → True/Not Given)
    await user.click(
      within(screen.getByRole('radiogroup', { name: 'The survey covered more than a thousand employees.' })).getByRole('radio', { name: 'True' }),
    );
    await user.click(
      within(screen.getByRole('radiogroup', { name: 'Every company in the survey allows remote work.' })).getByRole('radio', { name: 'Not Given' }),
    );

    await user.click(screen.getByRole('button', { name: 'Tiếp theo: Câu sau' }));
    // Câu 4 — text-blank
    await user.type(screen.getByLabelText('Ô trống 1'), 'communication');

    // Sang section speaking (single column — listening layout)
    await user.click(screen.getByRole('button', { name: 'Tiếp theo: Section 2' }));
    expect(await screen.findByText(/Introduce yourself/)).toBeInTheDocument(); // prompt record-audio
    expect(screen.queryByRole('button', { name: 'Câu 1' })).not.toBeInTheDocument(); // bar chip đổi theo section

    // Nộp bài — nút next bước cuối
    await user.click(screen.getByRole('button', { name: 'Nộp bài' }));
    const dialog = await screen.findByRole('dialog', { name: 'Nộp bài?' });
    expect(within(dialog).getByText(/Bạn đã trả lời 4\/5 câu/)).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Nộp bài' }));

    // POST đúng contract: idempotencyKey UUID + answer shapes per semantic
    const post = calls.find((c) => c.method === 'POST');
    expect(post?.url).toBe(`/api/exams/v1/attempts/${ATTEMPT_ID}/submit`);
    expect(post?.body).toMatchObject({
      idempotencyKey: expect.stringMatching(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/),
      answers: [
        { questionUuid: Q1.uuid, value: 'a' },
        { questionUuid: Q2.uuid, value: ['a', 'b', 'd'] },
        {
          questionUuid: Q3.uuid,
          value: [
            { statementId: 'st-1', value: 'true' },
            { statementId: 'st-2', value: 'not-given' },
          ],
        },
        { questionUuid: Q4.uuid, value: [{ blankId: 'b1', text: 'communication' }] },
      ],
    });

    // Poll → scored → kết quả: điểm + per-question badge (Đúng/Sai/Chờ AI)
    await waitFor(() => expect(screen.getByText(/Kết quả/)).toBeInTheDocument());
    expect(screen.getByText('Điểm')).toBeInTheDocument();
    expect(screen.getAllByText('Đúng')).toHaveLength(3); // q1 + q3 + q4 đúng
    expect(screen.getByText('Sai')).toBeInTheDocument(); // q2 nộp thiếu
    expect(screen.getByText('Chờ AI')).toBeInTheDocument(); // q5 ghi âm — mock AI pending
    expect(screen.getByText('Câu 2 — Chọn nhiều đáp án')).toBeInTheDocument();
  }, 20_000);

  it('palette: chip điều hướng câu + panel mở rộng hiện mọi section (Passage/Section)', async () => {
    const user = userEvent.setup();
    stubHappyPath([]);
    renderExam();
    await startExam(user);

    await screen.findByRole('radio', { name: 'It saves commuting time' });
    const bar = screen.getByRole('group', { name: 'Bảng câu hỏi' });
    await user.click(within(bar).getByRole('button', { name: 'Câu 4' })); // bar chip nhảy câu 4
    expect(screen.getByLabelText('Ô trống 1')).toBeInTheDocument();
    expect(within(bar).getByRole('button', { name: 'Câu 4' })).toHaveAttribute('aria-current', 'true');

    // Mở "Bảng câu hỏi" — grid mọi section
    await user.click(screen.getByRole('button', { name: 'Xem danh sách tất cả câu hỏi' }));
    const grid = screen.getByRole('group', { name: 'Passage 1' });
    expect(within(grid).getAllByRole('button')).toHaveLength(4);
    expect(screen.getByRole('group', { name: 'Section 2' })).toBeInTheDocument();
    await user.click(within(screen.getByRole('group', { name: 'Section 2' })).getByRole('button', { name: 'Câu 5' }));
    expect(await screen.findByText(/Introduce yourself/)).toBeInTheDocument();

    // Prev về section trước: label "Passage 1" — doltech nhảy về CÂU CUỐI của
    // passage trước (prevQuestionGroup cross-section)
    await user.click(screen.getByRole('button', { name: 'Trở lại: Passage 1' }));
    expect(screen.getByLabelText('Ô trống 1')).toBeInTheDocument(); // câu 4 (cuối reading)
    expect(within(bar).getByRole('button', { name: 'Câu 4' })).toHaveAttribute('aria-current', 'true');
  }, 20_000);

  it('resume draft → ContinueModal "Tiếp tục làm bài" → Làm tiếp khôi phục đáp án + vị trí', async () => {
    const user = userEvent.setup();
    stubHappyPath([]);
    saveExamDraft({
      formId: FORM_ID,
      answers: { [Q1.uuid]: ['a'] }, // renderer shape
      flags: {},
      sectionIndex: 0,
      questionIndex: 1, // đang ở câu 2
      remainingBySection: { 'sec-reading': 500 },
      savedAt: Date.now(),
    });
    renderExam();

    const dialog = await screen.findByRole('dialog', { name: 'Tiếp tục làm bài' });
    expect(within(dialog).getByText('4 câu')).toBeInTheDocument(); // còn 4/5
    expect(within(dialog).getByText('18 phút')).toBeInTheDocument(); // (500 + 600) / 60
    await user.click(within(dialog).getByRole('button', { name: 'Làm tiếp' }));

    // Khôi phục: chip 1 answered, đang ở câu 2 (checkbox hiện), timer còn 500s
    expect(await screen.findByRole('checkbox', { name: 'Video calls' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Câu 1 (đã trả lời)' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Câu 2' })).toHaveAttribute('aria-current', 'true');
    expect(screen.getByText(/^(08:20|08:19)s$/)).toBeInTheDocument(); // còn 500s theo draft
  });

  it('"Làm lại từ đầu" xoá draft — answered về 0', async () => {
    const user = userEvent.setup();
    stubHappyPath([]);
    saveExamDraft({
      formId: FORM_ID,
      answers: { [Q1.uuid]: ['a'] },
      flags: {},
      sectionIndex: 0,
      questionIndex: 1,
      remainingBySection: {},
      savedAt: Date.now(),
    });
    renderExam();
    const dialog = await screen.findByRole('dialog', { name: 'Tiếp tục làm bài' });
    await user.click(within(dialog).getByRole('button', { name: 'Làm lại từ đầu' }));

    expect(await screen.findByRole('radio', { name: 'It saves commuting time' })).toBeInTheDocument();
    expect(screen.getByText('Đã làm 0 / 4')).toBeInTheDocument();
    expect(screen.getByText(/^(10:00|09:59)s$/)).toBeInTheDocument(); // timer reset đủ 600s
  });

  it('submits with zero answers (answers optional) → result view', async () => {
    const user = userEvent.setup();
    const calls = stubHappyPath([]);
    renderExam();
    await startExam(user);
    await screen.findByRole('radio', { name: 'It saves commuting time' });

    // Nhảy thẳng tới bước cuối: chip 4 → next Section 2 → Nộp bài
    await user.click(screen.getByRole('button', { name: 'Câu 4' }));
    await user.click(screen.getByRole('button', { name: 'Tiếp theo: Section 2' }));
    await user.click(screen.getByRole('button', { name: 'Nộp bài' }));
    const dialog = await screen.findByRole('dialog', { name: 'Nộp bài?' });
    expect(within(dialog).getByText(/Bạn đã trả lời 0\/5 câu/)).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Nộp bài' }));

    const post = calls.find((c) => c.method === 'POST');
    expect(post?.body).toMatchObject({ answers: [] });
    await waitFor(() => expect(screen.getByText(/Kết quả/)).toBeInTheDocument());
  }, 20_000);

  it('409 on submit (attempt closed elsewhere) → attempt refetch flips to result', async () => {
    const user = userEvent.setup();
    stubHappyPath([], { submitStatus: 409 });
    renderExam();
    await startExam(user);
    await screen.findByRole('radio', { name: 'It saves commuting time' });

    await user.click(screen.getByRole('button', { name: 'Câu 4' }));
    await user.click(screen.getByRole('button', { name: 'Tiếp theo: Section 2' }));
    await user.click(screen.getByRole('button', { name: 'Nộp bài' }));
    const dialog = await screen.findByRole('dialog', { name: 'Nộp bài?' });
    await user.click(within(dialog).getByRole('button', { name: 'Nộp bài' }));

    // attempt đã đóng ở phiên khác — GET trả scored → view tự flip sang kết quả
    await waitFor(() => expect(screen.getByText(/Kết quả/)).toBeInTheDocument());
  }, 20_000);

  it('unknown form → Result 404', async () => {
    stubFetch(() => envelope(404, 'NOT_FOUND', 'form nope không tồn tại'));
    renderExam();
    expect(await screen.findByText('Không tìm thấy đề thi')).toBeInTheDocument();
  });

  it('attempt already scored on load → result view directly (no runner)', async () => {
    stubFetch((call) => {
      if (call.method === 'GET' && call.url.includes('/api/exams/v1/forms/')) return jsonResponse(200, FORM);
      if (call.method === 'GET' && call.url.includes('/api/exams/v1/attempts/')) return jsonResponse(200, scoredAttempt());
      return envelope(404, 'NOT_FOUND', `no route ${call.url}`);
    });
    renderExam();
    expect(await screen.findByText(/Kết quả/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Nộp bài' })).not.toBeInTheDocument();
  });

  it('attempt pending on load → scoring view → poll flips to result', async () => {
    stubFetch((call, nth) => {
      if (call.method === 'GET' && call.url.includes('/api/exams/v1/forms/')) return jsonResponse(200, FORM);
      if (call.method === 'GET' && call.url.includes('/api/exams/v1/attempts/')) {
        return nth <= 2 ? jsonResponse(200, pendingAttempt()) : jsonResponse(200, scoredAttempt());
      }
      return envelope(404, 'NOT_FOUND', `no route ${call.url}`);
    });
    renderExam();

    // Đang chấm (pending) — spinner + mã nộp bài
    expect(await screen.findByText('Đã nhận bài — đang chấm…')).toBeInTheDocument();
    expect(screen.getByText('sub-0002')).toBeInTheDocument();

    // Poll ~1s → scored → kết quả
    await waitFor(() => expect(screen.getByText(/Kết quả/)).toBeInTheDocument(), { timeout: 4_000 });
  }, 15_000);
});
