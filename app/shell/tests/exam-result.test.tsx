import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ResultPage, buildEntries } from '../src/pages/ResultPage';
import { ResultPalette } from '../src/components/exam-result/ResultPalette';
import { ExplanationCard } from '../src/components/exam-result/ExplanationCard';
import {
  bandFromRaw,
  bandFromResult,
  buildPaletteGroups,
  formatBand,
  paletteStatusOf,
  sectionHeaderOf,
  skillSummaries,
  toRenderedQuestion,
} from '../src/components/exam-result/model';
import { QuestionResultList } from '../src/components/exam-result/QuestionResultList';
import { ResultScoreSidebar } from '../src/components/exam-result/ResultScoreSidebar';
import type { AttemptResult, ExamAttempt, ExamForm, ExamQuestion, QuestionResult } from '../src/exam-api';

// Exam result screen (port student-test-result doltech): palette state, band
// mapping 0–9, explanation card, và luồng fetch ResultPage (mock fetch TẦNG
// fetch — mirror exam.test.tsx).

const ATTEMPT_ID = 'a0000000-0000-4000-8000-fiec00100000';
const FORM_ID = 'form-ielts-mock-001';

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
          ],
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
const Q5 = FORM.sections[1]!.questions[0]!;

function perQuestion(): QuestionResult[] {
  return [
    { questionUuid: Q1.uuid, semantic: 'single-choice', scorerKind: 'exact', score: 1, maxScore: 1, correct: true },
    { questionUuid: Q2.uuid, semantic: 'multi-choice', scorerKind: 'exact-set', score: 0, maxScore: 1, correct: false },
    { questionUuid: Q5.uuid, semantic: 'record-audio', scorerKind: 'ai-grading', score: null, maxScore: 1, correct: null },
  ];
}

function scoredResult(): AttemptResult {
  return {
    rawScore: 1,
    maxScore: 3,
    aiPending: true,
    scaled: {
      transform: 'ielts-band',
      skills: [
        { skill: 'reading', band: 3, correct: 1, total: 2, pending: false },
        { skill: 'speaking', band: null, correct: 0, total: 1, pending: true },
      ],
      overall: 3,
      cefr: null,
      range: null,
    },
    perQuestion: perQuestion(),
  };
}

function scoredAttempt(): ExamAttempt {
  return {
    attemptId: ATTEMPT_ID,
    formId: FORM_ID,
    userId: 'u1',
    status: 'scored',
    submissionId: 'sub-0001',
    submittedAt: '2026-10-30T10:00:00.000Z',
    scoredAt: '2026-10-30T10:00:03.000Z',
    result: scoredResult(),
  };
}

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  vi.unstubAllGlobals();
});

// ── Palette state ────────────────────────────────────────────────────────────

describe('palette state (QuestionPalletes port)', () => {
  it('paletteStatusOf: correct → correct, sai có điểm → wrong, AI chưa chấm → pending', () => {
    expect(paletteStatusOf(perQuestion()[0]!)).toBe('correct');
    expect(paletteStatusOf(perQuestion()[1]!)).toBe('wrong');
    expect(paletteStatusOf(perQuestion()[2]!)).toBe('pending');
  });

  it('chip hiển thị đủ 4 state correct/wrong/skipped/pending với số câu', () => {
    render(
      <ResultPalette
        groups={[
          {
            title: 'Passage 1',
            items: [
              { no: 1, status: 'correct' },
              { no: 2, status: 'wrong' },
              { no: 3, status: 'skipped' },
              { no: 4, status: 'pending' },
            ],
          },
        ]}
      />,
    );
    for (const no of [1, 2, 3, 4]) {
      expect(screen.getByTestId(`palette-chip-${no}`)).toHaveTextContent(String(no));
    }
    expect(screen.getByTestId('palette-chip-1')).toHaveAttribute('data-status', 'correct');
    expect(screen.getByTestId('palette-chip-2')).toHaveAttribute('data-status', 'wrong');
    expect(screen.getByTestId('palette-chip-3')).toHaveAttribute('data-status', 'skipped');
    expect(screen.getByTestId('palette-chip-4')).toHaveAttribute('data-status', 'pending');
    // header nhóm theo section — doltech "Passage N"/"Section N"
    expect(screen.getByText('Passage 1')).toBeInTheDocument();
  });

  it('click chip → onSelect + selected chip đổi outline (aria-pressed)', async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    const { rerender } = render(
      <ResultPalette
        groups={[{ items: [{ no: 1, status: 'correct' }, { no: 2, status: 'wrong' }] }]}
        currentNo={1}
        onSelect={onSelect}
      />,
    );
    expect(screen.getByTestId('palette-chip-1')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('palette-chip-2')).toHaveAttribute('aria-pressed', 'false');

    await user.click(screen.getByTestId('palette-chip-2'));
    expect(onSelect).toHaveBeenCalledWith(2);

    rerender(
      <ResultPalette
        groups={[{ items: [{ no: 1, status: 'correct' }, { no: 2, status: 'wrong' }] }]}
        currentNo={2}
        onSelect={onSelect}
      />,
    );
    expect(screen.getByTestId('palette-chip-2')).toHaveAttribute('aria-pressed', 'true');
  });
});

// ── Score circle band mapping (0–9) ─────────────────────────────────────────

describe('score band mapping 0–9 (ResultScore port)', () => {
  it('bandFromResult ưu tiên scaled.overall (server scorer duy nhất)', () => {
    expect(bandFromResult(scoredResult())).toBe(3);
  });

  it('bandFromResult fallback từ raw fraction khi không có scaled — .5-step clamp [1,9]', () => {
    expect(bandFromRaw(0, 3)).toBe(1); // clamp dưới
    expect(bandFromRaw(3, 3)).toBe(9); // đủ điểm → 9
    expect(bandFromRaw(1, 2)).toBe(4.5); // fraction 0.5 → 9 nửa band → 4.5
    expect(bandFromResult({ rawScore: 3, maxScore: 3, aiPending: false, perQuestion: [] })).toBe(9);
    expect(bandFromResult({ rawScore: 0, maxScore: 4, aiPending: false, perQuestion: [] })).toBe(1);
    expect(bandFromResult({ rawScore: 2, maxScore: 4, aiPending: false, scaled: null, perQuestion: [] })).toBe(4.5);
    expect(bandFromResult(null)).toBeNull();
  });

  it('bandFromRaw: 0 câu tổng → band 1 (không chia 0)', () => {
    expect(bandFromRaw(0, 0)).toBe(1);
  });

  it('formatBand — doltech ResultScore toFixed(1)', () => {
    expect(formatBand(6.5)).toBe('6.5');
    expect(formatBand(7)).toBe('7.0');
    expect(formatBand(null)).toBe('—');
  });

  it('skillSummaries: band per skill từ scaled + pending flag', () => {
    const skills = skillSummaries(FORM.sections, scoredResult());
    expect(skills).toHaveLength(2);
    expect(skills[0]).toMatchObject({ skill: 'reading', correct: 1, total: 2, pending: false, band: 3 });
    expect(skills[1]).toMatchObject({ skill: 'speaking', pending: true, band: null });
  });

  it('buildEntries: đánh số liên tục qua section + join perQuestion', () => {
    const entries = buildEntries(FORM.sections, perQuestion());
    expect(entries.map((e) => e.no)).toEqual([1, 2, 3]);
    expect(entries[0]!.result?.correct).toBe(true);
    expect(entries[2]!.result?.score).toBeNull();
  });

  it('buildPaletteGroups: header Passage/Section theo skill + đánh số liên tục + fallback wrong', () => {
    const groups = buildPaletteGroups(FORM.sections, perQuestion());
    // reading/speaking → "Passage N" (chỉ listening → "Section N" — doltech)
    expect(groups.map((g) => g.title)).toEqual(['Passage 1', 'Passage 2']);
    expect(sectionHeaderOf('sec-listening', 1)).toBe('Section 2');
    expect(groups[0]!.items.map((i) => i.no)).toEqual([1, 2]);
    expect(groups[0]!.items.map((i) => i.status)).toEqual(['correct', 'wrong']);
    expect(groups[1]!.items[0]!.status).toBe('pending');
    // Thiếu perQuestion cho câu → chip wrong
    const partial = buildPaletteGroups(FORM.sections, []);
    expect(partial[0]!.items.every((i) => i.status === 'wrong')).toBe(true);
  });

  it('toRenderedQuestion: payload đầy đủ (server view) → parseQuestion chuẩn', () => {
    const full = { ...Q1, correctOptions: ['a'] };
    const parsed = toRenderedQuestion(full);
    expect(parsed).not.toBeNull();
    expect(parsed?.semantic).toBe('single-choice');
    expect((parsed as { options?: unknown[] }).options).toHaveLength(3);
  });

  it('toRenderedQuestion: student view (strip server-only) vẫn normalize render được; semantic lạ → null', () => {
    // student view không correctOptions → nhánh normalize + cast
    const parsed = toRenderedQuestion(Q1);
    expect(parsed?.semantic).toBe('single-choice');
    expect((parsed as { options?: unknown[] }).options).toHaveLength(3);
    // text-blank student view: blanks thiếu correctAnswer
    const blank = toRenderedQuestion({
      uuid: 'u9',
      type: 't',
      semantic: 'text-blank',
      rendererId: 'text-blank',
      scorerKind: 'normalized-compare',
      editorValue: [{ type: 'paragraph', children: [{ text: 'A ' }, { blank: 'b1' }] }],
      blanks: [{ id: 'b1', no: 1 }],
    });
    expect(blank?.semantic).toBe('text-blank');
    // Thiếu semantic / semantic lạ chưa có renderer → null → fallback card
    expect(
      toRenderedQuestion({ uuid: 'u10', type: 't', rendererId: 'x', scorerKind: 'x' } as unknown as ExamQuestion),
    ).toBeNull();
    expect(
      toRenderedQuestion({ uuid: 'u11', type: 't', semantic: 'hologram', rendererId: 'x', scorerKind: 'x' } as unknown as ExamQuestion),
    ).toBeNull();
  });
});

// ── ExplanationCard ──────────────────────────────────────────────────────────

describe('ExplanationCard (ExplanationSummaryAndDetail port, non-gated)', () => {
  it('render header + đáp án đúng + giải thích khi có explanation', () => {
    render(<ExplanationCard no={1} correctAnswer="communication" explanation="Đồng nghĩa với async messaging." />);
    expect(screen.getByText('GIẢI THÍCH CÂU 1')).toBeInTheDocument();
    expect(screen.getByTestId('explanation-correct-answer')).toHaveTextContent('communication');
    expect(screen.getByTestId('explanation-detail')).toHaveTextContent('async messaging');
  });

  it('không có explanation → hint mờ, không render text giải thích', () => {
    render(<ExplanationCard no={2} />);
    expect(screen.getByText('GIẢI THÍCH CÂU 2')).toBeInTheDocument();
    expect(screen.getByTestId('explanation-empty')).toBeInTheDocument();
    expect(screen.queryByTestId('explanation-detail')).not.toBeInTheDocument();
    expect(screen.queryByTestId('explanation-correct-answer')).not.toBeInTheDocument();
  });

  it('locked → placeholder gating (NonPremium variant) thay vì nội dung', () => {
    render(<ExplanationCard no={3} explanation="bị khoá" locked />);
    expect(screen.getByTestId('explanation-locked')).toBeInTheDocument();
    expect(screen.queryByTestId('explanation-detail')).not.toBeInTheDocument();
  });

  it('có đáp án nhưng không giải thích → hint rỗng (không lỗi layout)', () => {
    render(<ExplanationCard no={4} correctAnswer="Friday" />);
    expect(screen.getByTestId('explanation-correct-answer')).toHaveTextContent('Friday');
    expect(screen.getByTestId('explanation-empty')).toHaveTextContent('');
  });
});

// ── Sidebar + question list edge ─────────────────────────────────────────────

describe('ResultScoreSidebar + QuestionResultList', () => {
  it('sidebar render CEFR badge khi có + vòng tròn band', () => {
    render(
      <ResultScoreSidebar band={6.5} correctCount={3} totalCount={4} cefr="B2" skills={[]} />,
    );
    expect(screen.getByText('CEFR B2')).toBeInTheDocument();
    // band hiện 2 nơi: txt-score trong circle + band-overall lớn
    expect(screen.getAllByText('6.5')).toHaveLength(2);
    expect(screen.getByText('/ 9.0')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Band 6.5 trên 9' })).toBeInTheDocument();
  });

  it('câu thiếu perQuestion → badge Chờ AI + điểm 0/1; semantic lạ → fallback card', () => {
    render(
      <QuestionResultList
        entries={[
          { no: 1, question: Q1 }, // không result
          {
            no: 2,
            question: { uuid: 'u-x', type: 't', semantic: 'hologram', rendererId: 'x', scorerKind: 'x' } as unknown as ExamQuestion,
          },
        ]}
      />,
    );
    // entry 1: renderer thường + Chờ AI (cả 2 entry đều thiếu result → 2 badge)
    expect(screen.getAllByText('Chờ AI')).toHaveLength(2);
    expect(screen.getAllByText('0/1')).toHaveLength(2);
    // entry 2: fallback card thay vì crash
    expect(screen.getByText(/chưa có renderer kết quả/)).toBeInTheDocument();
  });
});

// ── ResultPage (fetch flow + layout wiring) ─────────────────────────────────

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

function renderResult(attemptId = ATTEMPT_ID) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <ResultPage userTestId={attemptId} />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('ResultPage — exam result screen', () => {
  it('scored attempt → layout đầy đủ: score circle band, marking, palette footer, giải thích', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes('/api/exams/v1/attempts/')) return Promise.resolve(jsonResponse(200, scoredAttempt()));
        if (url.includes('/api/exams/v1/forms/')) return Promise.resolve(jsonResponse(200, FORM));
        return Promise.resolve(jsonResponse(404, { error: { code: 'NOT_FOUND', message: 'no route', requestId: null, details: null } }));
      }),
    );
    renderResult();

    // Header + band tổng (scaled.overall = 3)
    expect(await screen.findByText(/Kết quả — IELTS Mock/)).toBeInTheDocument();
    expect(screen.getAllByText('3.0').length).toBeGreaterThan(0); // circle + band text
    // Vòng tròn điểm — svg arc yellow100 (stroke attr từ colorsV2)
    expect(document.querySelector('.result-score svg circle[stroke="#FF991F"]')).not.toBeNull();

    // Marking overlay từng câu: Đúng / Sai / Chờ AI + điểm
    expect(screen.getByText('Đúng')).toBeInTheDocument(); // badge câu 1
    expect(screen.getByText('Sai')).toBeInTheDocument();
    expect(screen.getByText('Chờ AI')).toBeInTheDocument();

    // Câu render lại read-only qua fe-shared renderer (disabled)
    expect(screen.getByText('It saves commuting time')).toBeInTheDocument();
    expect(screen.getByText(/Introduce yourself/)).toBeInTheDocument();
    expect(screen.getAllByText('GIẢI THÍCH CÂU 1', { exact: false }).length).toBeGreaterThan(0);

    // Footer: Làm đúng 1/3 + palette chips đủ state + audio placeholder disabled
    expect(screen.getAllByText(/Làm đúng/).length).toBeGreaterThan(0);
    const footerNav = screen.getByRole('navigation', { name: 'Điều hướng câu hỏi' });
    const barChip = (no: number) => within(footerNav).getByTestId(`palette-chip-${no}`);
    expect(barChip(1)).toHaveAttribute('data-status', 'correct');
    expect(barChip(2)).toHaveAttribute('data-status', 'wrong');
    expect(barChip(3)).toHaveAttribute('data-status', 'pending');
    expect(within(footerNav).getByRole('button', { name: /Nghe lại/ })).toBeDisabled();

    // Sidebar palette (QuestionPalletes port): nhóm theo section header
    expect(screen.getByText('Passage 1')).toBeInTheDocument();
    expect(screen.getByText('Passage 2')).toBeInTheDocument();

    // Skill band rows từ scaled.skills
    expect(screen.getByTestId('skill-band-reading')).toHaveTextContent('3.0 (1/2)');
    expect(screen.getByTestId('skill-band-speaking')).toHaveTextContent('Đang chờ AI');
  });

  it('click chip palette → scroll target question + nút Trước/Tiếp điều hướng', async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      'fetch',
      vi.fn((input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes('/api/exams/v1/attempts/')) return Promise.resolve(jsonResponse(200, scoredAttempt()));
        if (url.includes('/api/exams/v1/forms/')) return Promise.resolve(jsonResponse(200, FORM));
        return Promise.resolve(jsonResponse(404, { error: { code: 'NOT_FOUND', message: 'no route', requestId: null, details: null } }));
      }),
    );
    renderResult();
    await screen.findByText(/Kết quả — IELTS Mock/);

    // Ban đầu: câu 1 selected → Trước disabled, Tiếp enabled
    expect(screen.getByRole('button', { name: /Trước/ })).toBeDisabled();
    expect(screen.getByRole('button', { name: /Tiếp/ })).toBeEnabled();

    // Click chip câu 3 (footer bar) → selected chuyển + element target tồn tại
    // (scrollIntoView guard jsdom)
    const footerNav = screen.getByRole('navigation', { name: 'Điều hướng câu hỏi' });
    const el3 = document.getElementById('question-result-3');
    expect(el3).not.toBeNull();
    el3!.scrollIntoView = vi.fn();
    await user.click(within(footerNav).getByTestId('palette-chip-3'));
    expect(within(footerNav).getByTestId('palette-chip-3')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: /Tiếp/ })).toBeDisabled();
    await waitFor(() => expect(el3!.scrollIntoView).toHaveBeenCalled());

    // Trước → về câu 2
    await user.click(screen.getByRole('button', { name: /Trước/ }));
    expect(within(footerNav).getByTestId('palette-chip-2')).toHaveAttribute('aria-pressed', 'true');
  });

  it('attempt pending → spinner đang chấm (chưa có layout kết quả)', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes('/api/exams/v1/attempts/')) {
          return Promise.resolve(jsonResponse(200, { ...scoredAttempt(), status: 'pending', result: null }));
        }
        return Promise.resolve(jsonResponse(404, { error: { code: 'NOT_FOUND', message: 'no route', requestId: null, details: null } }));
      }),
    );
    renderResult();
    // Spinner label = aria-label (role=status), không phải text
    expect(await screen.findByRole('status', { name: 'Đang chấm bài' })).toBeInTheDocument();
  });

  it('attempt 404 → Result 404', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve(jsonResponse(404, { error: { code: 'NOT_FOUND', message: 'attempt nope', requestId: null, details: null } })),
      ),
    );
    renderResult('nope-attempt');
    expect(await screen.findByText('Không tìm thấy bài làm')).toBeInTheDocument();
    expect(screen.getByText('userTestId: nope-attempt')).toBeInTheDocument();
  });

  it('scored nhưng thiếu result → alert warning', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes('/api/exams/v1/attempts/')) {
          return Promise.resolve(jsonResponse(200, { ...scoredAttempt(), result: null }));
        }
        return Promise.resolve(jsonResponse(404, { error: { code: 'NOT_FOUND', message: 'no route', requestId: null, details: null } }));
      }),
    );
    renderResult();
    expect(await screen.findByText('Attempt đã chấm xong nhưng chưa có dữ liệu kết quả.')).toBeInTheDocument();
  });

  it('đề lỗi fetch form → vẫn hiện layout với title fallback formId', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes('/api/exams/v1/attempts/')) return Promise.resolve(jsonResponse(200, scoredAttempt()));
        if (url.includes('/api/exams/v1/forms/')) {
          return Promise.resolve(jsonResponse(404, { error: { code: 'NOT_FOUND', message: 'form gone', requestId: null, details: null } }));
        }
        return Promise.resolve(jsonResponse(404, { error: { code: 'NOT_FOUND', message: 'no route', requestId: null, details: null } }));
      }),
    );
    renderResult();
    expect(await screen.findByText(new RegExp(`Kết quả — ${FORM_ID}`))).toBeInTheDocument();
    // Không có form → không có câu nào, palette rỗng, footer vẫn render
    expect(screen.queryByTestId('palette-chip-1')).not.toBeInTheDocument();
    expect(within(screen.getByRole('navigation', { name: 'Điều hướng câu hỏi' })).getByRole('button', { name: /Trước/ })).toBeDisabled();
  });
});
