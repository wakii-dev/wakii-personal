import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ExamPage } from '../src/pages/ExamPage';
import type { ExamAttempt, ExamForm } from '../src/exam-api';

// T4 student flow (task_c5a96a6dd197): /exam/:id — hiển thị đề → chọn đáp án → nộp
// (202 + handle) → poll attempt → kết quả. Mock fetch TẦNG fetch (timeoutFetch bind
// lazy — mirror login.test.tsx); fixture mirror mock data T3 (services/exams-svc
// forms.data.ts, student view — server-only answer fields đã strip).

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

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  vi.unstubAllGlobals();
});

describe('ExamPage /exam/:id — student flow (T4)', () => {
  it('renders form: sections, questions, answer inputs (student view)', async () => {
    stubFetch(() => jsonResponse(200, FORM));
    renderExam();

    // Đề hiện đầy đủ: tiêu đề + section + prompt câu ghi âm
    expect(await screen.findByRole('heading', { name: FORM.title })).toBeInTheDocument();
    expect(screen.getByText('Reading — gadgets & remote work')).toBeInTheDocument();
    expect(screen.getByText(/Introduce yourself/)).toBeInTheDocument();

    // Renderer theo semantic: radio / checkbox / TFN / ô điền
    expect(screen.getByRole('radio', { name: 'It saves commuting time' })).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: 'Video calls' })).toBeInTheDocument();
    expect(screen.getByText(/The survey covered more than a thousand employees/)).toBeInTheDocument();
    expect(screen.getByLabelText('Ô trống 1')).toBeInTheDocument();
  });

  it('answers every semantic → submit posts contract shapes → scored → result view', async () => {
    const user = userEvent.setup();
    const calls = stubFetch((call, nth) => {
      if (call.method === 'GET' && call.url.includes('/api/exams/v1/forms/')) return jsonResponse(200, FORM);
      if (call.method === 'POST' && call.url.includes('/submit')) return jsonResponse(202, pendingAttempt());
      // attempt poll sau invalidate → scored ngay
      if (call.method === 'GET' && call.url.includes('/api/exams/v1/attempts/')) {
        return nth > 2 ? jsonResponse(200, scoredAttempt()) : jsonResponse(200, openAttempt());
      }
      return envelope(404, 'NOT_FOUND', `no route ${call.url}`);
    });
    renderExam();

    await screen.findByRole('heading', { name: FORM.title });

    // single-choice
    await user.click(screen.getByRole('radio', { name: 'It saves commuting time' }));
    // multi-choice: a + b + d
    await user.click(screen.getByRole('checkbox', { name: 'Video calls' }));
    await user.click(screen.getByRole('checkbox', { name: 'Shared documents' }));
    await user.click(screen.getByRole('checkbox', { name: 'Chat channels' }));
    // three-way: st-1 Đúng, st-2 Không đề cập (scope theo radiogroup từng phát biểu)
    await user.click(
      within(screen.getByRole('radiogroup', { name: 'Phát biểu 1' })).getByRole('radio', { name: 'Đúng' }),
    );
    await user.click(
      within(screen.getByRole('radiogroup', { name: 'Phát biểu 2' })).getByRole('radio', { name: 'Không đề cập' }),
    );
    // text-blank
    await user.type(screen.getByLabelText('Ô trống 1'), 'communication');

    // 4/5 câu trả lời (record-audio bỏ trống có chủ đích)
    expect(screen.getByText(/Đã trả lời/)).toHaveTextContent('4/5');

    // Nộp bài → Modal xác nhận → OK
    await user.click(screen.getByRole('button', { name: /Nộp bài/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Nộp bài?' });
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
  }, 15_000);

  it('submits with zero answers (answers optional) → result view', async () => {
    const user = userEvent.setup();
    const calls = stubFetch((call, nth) => {
      if (call.method === 'GET' && call.url.includes('/api/exams/v1/forms/')) return jsonResponse(200, FORM);
      if (call.method === 'POST' && call.url.includes('/submit')) return jsonResponse(202, pendingAttempt());
      if (call.method === 'GET' && call.url.includes('/api/exams/v1/attempts/')) {
        return nth > 2 ? jsonResponse(200, scoredAttempt()) : jsonResponse(200, openAttempt());
      }
      return envelope(404, 'NOT_FOUND', `no route ${call.url}`);
    });
    renderExam();
    await screen.findByRole('heading', { name: FORM.title });

    await user.click(screen.getByRole('button', { name: /Nộp bài/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Nộp bài?' });
    await user.click(within(dialog).getByRole('button', { name: 'Nộp bài' }));

    const post = calls.find((c) => c.method === 'POST');
    expect(post?.body).toMatchObject({ answers: [] });
    await waitFor(() => expect(screen.getByText(/Kết quả/)).toBeInTheDocument());
  }, 15_000);

  it('409 on submit (attempt closed elsewhere) → attempt refetch flips to result', async () => {
    const user = userEvent.setup();
    stubFetch((call, nth) => {
      if (call.method === 'GET' && call.url.includes('/api/exams/v1/forms/')) return jsonResponse(200, FORM);
      if (call.method === 'POST' && call.url.includes('/submit')) {
        return envelope(409, 'CONFLICT', 'attempt already closed with a different idempotency key');
      }
      if (call.method === 'GET' && call.url.includes('/api/exams/v1/attempts/')) {
        return nth > 2 ? jsonResponse(200, scoredAttempt()) : jsonResponse(200, openAttempt());
      }
      return envelope(404, 'NOT_FOUND', `no route ${call.url}`);
    });
    renderExam();
    await screen.findByRole('heading', { name: FORM.title });

    await user.click(screen.getByRole('button', { name: /Nộp bài/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Nộp bài?' });
    await user.click(within(dialog).getByRole('button', { name: 'Nộp bài' }));

    // attempt đã đóng ở phiên khác — GET trả scored → view tự flip sang kết quả
    await waitFor(() => expect(screen.getByText(/Kết quả/)).toBeInTheDocument());
  }, 15_000);

  it('unknown form → Result 404', async () => {
    stubFetch(() => envelope(404, 'NOT_FOUND', 'form nope không tồn tại'));
    renderExam();
    expect(await screen.findByText('Không tìm thấy đề thi')).toBeInTheDocument();
  });

  it('attempt already scored on load → result view directly (no form)', async () => {
    stubFetch((call) => {
      if (call.method === 'GET' && call.url.includes('/api/exams/v1/forms/')) return jsonResponse(200, FORM);
      if (call.method === 'GET' && call.url.includes('/api/exams/v1/attempts/')) return jsonResponse(200, scoredAttempt());
      return envelope(404, 'NOT_FOUND', `no route ${call.url}`);
    });
    renderExam();
    expect(await screen.findByText(/Kết quả/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Nộp bài/ })).not.toBeInTheDocument();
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
