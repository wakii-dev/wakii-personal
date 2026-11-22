import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SheetKioskRoute } from '../src/pages/sheet/SheetLoginPage';
import {
  FIXTURE_SHEETS,
  FIXTURE_SHEET_FORMS,
  canSheetTransition,
  fixtureSheetAttempt,
  isSheetClosed,
  validatePaperScores,
  verifySheetTestCode,
} from '../src/pages/sheet/sheet-model';

// WEAVER sheet kiosk (HOI-11) — port doltech pages/sheet/{toeic,sat,final-test}:
// login (test code) → public start → doing (ExamRunner delegate) → result;
// offline-input validate điểm giấy per part (TOEIC L/R, SAT R/W+M, final-test
// per skill). Mock fetch tầng fetch như exam-flow.test.tsx: public sheet + forms
// 404 → fixture fallback (live-first), submit/attempt theo contract exams.yaml.

const TOEIC = FIXTURE_SHEETS['toeic:toeic-01']!;
const SAT = FIXTURE_SHEETS['sat:sat-01']!;
const FINAL = FIXTURE_SHEETS['final-test:final-01']!;

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

/**
 * Stub fetch kiosk: public-sheet + forms → 404 (ép fixture fallback);
 * POST submit → 202; GET attempts → theo attemptAfterSubmit sau khi submit.
 */
function stubSheetFetch(opts?: { attemptAfterSubmit?: 'pending' | 'scored' }) {
  let submitted = false;
  const calls: string[] = [];
  const fn = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? 'GET';
    calls.push(`${method} ${url}`);
    if (url.includes('/api/exams/v1/public/sheet/')) {
      // Contract chưa có service → live-first rơi về fixture
      return Promise.resolve(jsonResponse(404, { error: { code: 'NOT_FOUND', message: url } }));
    }
    if (method === 'GET' && url.includes('/api/exams/v1/forms/')) {
      return Promise.resolve(jsonResponse(404, { error: { code: 'NOT_FOUND', message: url } }));
    }
    if (method === 'POST' && url.includes('/submit')) {
      submitted = true;
      return Promise.resolve(jsonResponse(202, { status: 'pending' }));
    }
    if (method === 'GET' && url.includes('/api/exams/v1/attempts/')) {
      const attemptId = decodeURIComponent(url.split('/attempts/')[1] ?? '');
      const form = Object.values(FIXTURE_SHEET_FORMS).find((f) => f.mockAttemptId === attemptId);
      if (!form) {
        return Promise.resolve(jsonResponse(404, { error: { code: 'NOT_FOUND', message: url } }));
      }
      if (!submitted || !opts?.attemptAfterSubmit) {
        return Promise.resolve(
          jsonResponse(200, { ...fixtureSheetAttempt(form.id), status: 'open', result: null, submissionId: null, submittedAt: null, scoredAt: null }),
        );
      }
      if (opts.attemptAfterSubmit === 'pending') {
        return Promise.resolve(
          jsonResponse(200, { ...fixtureSheetAttempt(form.id), status: 'pending', result: null, scoredAt: null }),
        );
      }
      return Promise.resolve(jsonResponse(200, fixtureSheetAttempt(form.id)));
    }
    return Promise.resolve(jsonResponse(404, { error: { code: 'NOT_FOUND', message: url } }));
  });
  return { fn, calls, wasSubmitted: () => submitted };
}

function renderSheet(path: string) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/sheet/:type/:id" element={<SheetKioskRoute />} />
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

// ── Unit: state machine + guards + validation (contract HOI-11) ──────────────

describe('sheet-model — flow state machine', () => {
  it('happy path login→start→doing→result + nhánh offline + terminal', () => {
    expect(canSheetTransition('LOGIN', 'START')).toBe(true);
    expect(canSheetTransition('START', 'DOING')).toBe(true);
    expect(canSheetTransition('DOING', 'RESULT')).toBe(true);
    // Không bỏ bước: LOGIN không vào thẳng DOING/RESULT
    expect(canSheetTransition('LOGIN', 'DOING')).toBe(false);
    expect(canSheetTransition('LOGIN', 'RESULT')).toBe(false);
    // Nhánh giấy từ login
    expect(canSheetTransition('LOGIN', 'OFFLINE_INPUT')).toBe(true);
    expect(canSheetTransition('OFFLINE_INPUT', 'OFFLINE_SUBMITTED')).toBe(true);
    expect(canSheetTransition('OFFLINE_INPUT', 'LOGIN')).toBe(true);
    // Terminal — kiosk reset là force riêng, không phải edge
    expect(canSheetTransition('RESULT', 'LOGIN')).toBe(false);
    expect(canSheetTransition('OFFLINE_SUBMITTED', 'LOGIN')).toBe(false);
    // Guard hết hạn là edge force từ LOGIN/START
    expect(canSheetTransition('LOGIN', 'EXPIRED')).toBe(true);
    expect(canSheetTransition('START', 'EXPIRED')).toBe(true);
    expect(canSheetTransition('EXPIRED', 'START')).toBe(false);
  });

  it('isSheetClosed — closedAt quá khứ mới hết hạn', () => {
    expect(isSheetClosed(FIXTURE_SHEETS['final-test:final-expired']!)).toBe(true);
    expect(isSheetClosed(TOEIC)).toBe(false); // closedAt null
    expect(isSheetClosed({ ...TOEIC, closedAt: '2999-01-01T00:00:00.000Z' })).toBe(false);
  });

  it('verifySheetTestCode — required / sai mã / khớp case-insensitive', () => {
    expect(verifySheetTestCode(TOEIC, '  ').ok).toBe(false);
    expect(verifySheetTestCode(TOEIC, 'SAI-MA').error).toBe(
      'Mã đề không đúng. Vui lòng kiểm tra lại mã in trên phiếu.',
    );
    expect(verifySheetTestCode(TOEIC, ' toeic01 ').ok).toBe(true);
  });
});

describe('sheet-model — validatePaperScores per loại đề', () => {
  it('TOEIC L/R: bắt buộc, số nguyên, 5–495', () => {
    const parts = TOEIC.parts;
    expect(validatePaperScores(parts, {}).errors).toEqual({
      listening: 'Vui lòng nhập điểm Listening',
      reading: 'Vui lòng nhập điểm Reading',
    });
    expect(validatePaperScores(parts, { listening: 'abc', reading: '450' }).errors.listening).toBe(
      'Điểm Listening phải là số nguyên',
    );
    expect(validatePaperScores(parts, { listening: '500', reading: '450' }).errors.listening).toBe(
      'Điểm Listening phải từ 5 đến 495',
    );
    expect(validatePaperScores(parts, { listening: '4', reading: '450' }).errors.listening).toBe(
      'Điểm Listening phải từ 5 đến 495',
    );
    const ok = validatePaperScores(parts, { listening: '400', reading: '450' });
    expect(ok.ok).toBe(true);
    expect(ok.total).toBe(850);
  });

  it('SAT R/W + Math: 200–800 mỗi section', () => {
    const parts = SAT.parts;
    expect(validatePaperScores(parts, { readingWriting: '150', math: '740' }).errors.readingWriting).toBe(
      'Điểm Reading & Writing phải từ 200 đến 800',
    );
    expect(validatePaperScores(parts, { readingWriting: '900', math: '740' }).errors.readingWriting).toBe(
      'Điểm Reading & Writing phải từ 200 đến 800',
    );
    const ok = validatePaperScores(parts, { readingWriting: '700', math: '740' });
    expect(ok.ok).toBe(true);
    expect(ok.total).toBe(1440);
  });

  it('final-test per skill: 0–100 từng skill', () => {
    const parts = FINAL.parts;
    expect(parts.map((p) => p.key)).toEqual(['reading', 'listening', 'writing', 'speaking']);
    expect(validatePaperScores(parts, { reading: '120', listening: '90', writing: '80', speaking: '70' }).errors.reading).toBe(
      'Điểm Reading phải từ 0 đến 100',
    );
    const ok = validatePaperScores(parts, { reading: '100', listening: '90', writing: '80', speaking: '70' });
    expect(ok.ok).toBe(true);
    expect(ok.total).toBe(340);
  });
});

// ── Integration: kiosk flow ──────────────────────────────────────────────────

describe('SheetKioskRoute — LOGIN (port FinalTestCourseSheetLoginPage)', () => {
  it('kiosk chrome tối giản + mã đề sai chặn tại LOGIN', async () => {
    const user = userEvent.setup();
    vi.stubGlobal('fetch', stubSheetFetch().fn);
    renderSheet(`/sheet/${TOEIC.type}/${TOEIC.id}`);

    // Chrome: header logo + nhãn kiosk, KHÔNG user menu
    expect(await screen.findByText('Final Test Kiosk')).toBeInTheDocument();
    expect(screen.getByText('Wakii English')).toBeInTheDocument();
    expect(screen.queryByText('Tài khoản')).toBeNull();

    // Copy port: "👋 Chào mừng đến bài kiểm tra … của Wakii English !!!"
    expect(screen.getByText(/Chào mừng đến bài kiểm tra TOEIC Final Test — Khóa 2026A/)).toBeInTheDocument();
    expect(screen.getByText('Vui lòng nhập mã đề thi in trên phiếu để bắt đầu làm bài test')).toBeInTheDocument();

    // Bỏ trống → lỗi required
    await user.click(screen.getByRole('button', { name: 'Vào làm bài' }));
    expect(screen.getByText('Vui lòng nhập mã đề thi')).toBeInTheDocument();

    // Sai mã → lỗi + vẫn ở LOGIN
    await user.type(screen.getByLabelText(/^Mã đề thi/), 'SAI-MA');
    await user.click(screen.getByRole('button', { name: 'Vào làm bài' }));
    expect(screen.getByText('Mã đề không đúng. Vui lòng kiểm tra lại mã in trên phiếu.')).toBeInTheDocument();
    expect(screen.getByLabelText(/^Mã đề thi/)).toBeInTheDocument();
  });

  it('type lạ → kiosk 404', async () => {
    vi.stubGlobal('fetch', stubSheetFetch().fn);
    renderSheet('/sheet/ielts/xyz');
    expect(await screen.findByText('Không tìm thấy đề thi')).toBeInTheDocument();
  });

  it('sheet hết hạn → màn expired (port ExpiredFinalTestPage)', async () => {
    vi.stubGlobal('fetch', stubSheetFetch().fn);
    renderSheet('/sheet/final-test/final-expired');
    expect(await screen.findByText('Bài test đã hết hạn !!!')).toBeInTheDocument();
    expect(screen.getByText(/Liên hệ giáo viên để gia hạn bài nhé\./)).toBeInTheDocument();
    expect(screen.queryByLabelText(/^Mã đề thi/)).toBeNull();
  });
});

describe('SheetKioskRoute — LOGIN → START → DOING → RESULT (toeic)', () => {
  it('mã đúng → intro cards → ExamRunner → nộp → chấm xong → kết quả → reset kiosk', async () => {
    const user = userEvent.setup();
    const stub = stubSheetFetch({ attemptAfterSubmit: 'scored' });
    vi.stubGlobal('fetch', stub.fn);
    renderSheet(`/sheet/toeic/${TOEIC.id}`);

    // LOGIN → START
    await screen.findByText('Final Test Kiosk');
    await user.type(screen.getByLabelText(/^Mã đề thi/), TOEIC.testCode);
    await user.click(screen.getByRole('button', { name: 'Vào làm bài' }));

    // START — intro port IntroductionPage: greeting + card per part (sheet.parts)
    expect(await screen.findByText(/Chào mừng Học viên/)).toBeInTheDocument();
    expect(screen.getByText('1. Listening')).toBeInTheDocument();
    expect(screen.getByText('2. Reading')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Bắt đầu/ })).toBeInTheDocument();

    // START → DOING
    await user.click(screen.getByRole('button', { name: /Bắt đầu/ }));
    const startDialog = await screen.findByRole('dialog', { name: 'Bắt đầu' });
    await user.click(within(startDialog).getByRole('button', { name: 'Start' }));

    // DOING — ExamRunner delegate (topbar headline = form title)
    expect(await screen.findByText('TOEIC Final Test — Khóa 2026A')).toBeInTheDocument();

    // Trả lời 4 câu rồi nộp
    await user.click(screen.getByRole('radio', { name: 'Đáp án đúng L1' }));
    await user.click(screen.getByRole('button', { name: 'Tiếp theo: Câu sau' }));
    await user.click(screen.getByRole('radio', { name: 'Đáp án đúng L2' }));
    await user.click(screen.getByRole('button', { name: 'Tiếp theo: Passage 2' }));
    await user.click(screen.getByRole('radio', { name: 'Đáp án đúng R1' }));
    await user.click(screen.getByRole('button', { name: 'Tiếp theo: Câu sau' }));
    await user.click(screen.getByRole('radio', { name: 'Đáp án đúng R2' }));
    await user.click(screen.getByRole('button', { name: 'Nộp bài' }));
    const dialog = await screen.findByRole('dialog', { name: 'Nộp bài?' });
    await user.click(within(dialog).getByRole('button', { name: 'Nộp bài' }));

    // Submit contract: POST /attempts/{attemptId}/submit (mockAttemptId của form)
    expect(
      stub.calls.includes('POST /api/exams/v1/attempts/attempt-sheet-toeic-01/submit'),
    ).toBe(true);

    // RESULT — attempt scored → tổng điểm + chi tiết từng phần
    expect(await screen.findByText(/Kết quả bài kiểm tra TOEIC Final Test — Khóa 2026A/)).toBeInTheDocument();
    expect(screen.getByText('Trả lời đúng 4/4 câu')).toBeInTheDocument();
    expect(screen.getByText('Listening — Part 2')).toBeInTheDocument();
    expect(screen.getAllByText('2/2 câu đúng').length).toBe(2);
    expect(screen.getByText('Reading — Part 5')).toBeInTheDocument();

    // RESULT terminal — "Kết thúc" force-reset về LOGIN cho học viên tiếp theo
    await user.click(screen.getByRole('button', { name: 'Kết thúc' }));
    expect(await screen.findByLabelText(/^Mã đề thi/)).toBeInTheDocument();
  });

  it('sau nộp attempt pending → màn đang chấm (port FinishedTestContent copy)', async () => {
    const user = userEvent.setup();
    vi.stubGlobal('fetch', stubSheetFetch({ attemptAfterSubmit: 'pending' }).fn);
    renderSheet(`/sheet/toeic/${TOEIC.id}`);

    await screen.findByText('Final Test Kiosk');
    await user.type(screen.getByLabelText(/^Mã đề thi/), TOEIC.testCode);
    await user.click(screen.getByRole('button', { name: 'Vào làm bài' }));
    await user.click(await screen.findByRole('button', { name: /Bắt đầu/ }));
    const startDialog = await screen.findByRole('dialog', { name: 'Bắt đầu' });
    await user.click(within(startDialog).getByRole('button', { name: 'Start' }));
    await screen.findByText('TOEIC Final Test — Khóa 2026A');

    await user.click(screen.getByRole('radio', { name: 'Đáp án đúng L1' }));
    await user.click(screen.getByRole('button', { name: 'Tiếp theo: Câu sau' }));
    await user.click(screen.getByRole('radio', { name: 'Đáp án đúng L2' }));
    await user.click(screen.getByRole('button', { name: 'Tiếp theo: Passage 2' }));
    await user.click(screen.getByRole('radio', { name: 'Đáp án đúng R1' }));
    await user.click(screen.getByRole('button', { name: 'Tiếp theo: Câu sau' }));
    await user.click(screen.getByRole('radio', { name: 'Đáp án đúng R2' }));
    await user.click(screen.getByRole('button', { name: 'Nộp bài' }));
    const dialog = await screen.findByRole('dialog', { name: 'Nộp bài?' });
    await user.click(within(dialog).getByRole('button', { name: 'Nộp bài' }));

    expect(await screen.findByText('Bạn đã hoàn thành bài test !!!')).toBeInTheDocument();
    expect(screen.getByText('Bài thi đang được chấm và sớm gửi lại kết quả cho bạn')).toBeInTheDocument();
  });
});

// ── Integration: offline-input (paper-score entry) ───────────────────────────

async function gotoOfflineInput(user: ReturnType<typeof userEvent.setup>, sheet: typeof TOEIC) {
  vi.stubGlobal('fetch', stubSheetFetch().fn);
  renderSheet(`/sheet/${sheet.type}/${sheet.id}`);
  await screen.findByText('Final Test Kiosk');
  await user.click(screen.getByRole('button', { name: 'Nhập điểm bài làm giấy' }));
  expect(await screen.findByText('Nhập điểm bài làm giấy')).toBeInTheDocument();
}

describe('SheetOfflineInputPage — TOEIC L/R', () => {
  it('bắt buộc + range 5–495, hợp lệ thì sang màn đã lưu', async () => {
    const user = userEvent.setup();
    await gotoOfflineInput(user, TOEIC);

    // Submit rỗng → lỗi cả 2 part
    await user.click(screen.getByRole('button', { name: 'Lưu điểm' }));
    expect(screen.getByText('Vui lòng nhập điểm Listening')).toBeInTheDocument();
    expect(screen.getByText('Vui lòng nhập điểm Reading')).toBeInTheDocument();

    // Listening 500 vượt scale TOEIC
    await user.type(screen.getByLabelText(/^Điểm Listening\*?$/), '500');
    await user.click(screen.getByRole('button', { name: 'Lưu điểm' }));
    expect(screen.getByText('Điểm Listening phải từ 5 đến 495')).toBeInTheDocument();

    // Hợp lệ — preview tổng 850 rồi lưu
    await user.clear(screen.getByLabelText(/^Điểm Listening\*?$/));
    await user.type(screen.getByLabelText(/^Điểm Listening\*?$/), '400');
    await user.type(screen.getByLabelText(/^Điểm Reading\*?$/), '450');
    expect(screen.getByText('850')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Lưu điểm' }));
    expect(await screen.findByText('Đã lưu điểm bài làm giấy')).toBeInTheDocument();

    // Terminal — Kết thúc reset kiosk về LOGIN
    await user.click(screen.getByRole('button', { name: 'Kết thúc' }));
    expect(await screen.findByLabelText(/^Mã đề thi/)).toBeInTheDocument();
  });
});

describe('SheetOfflineInputPage — SAT R/W + Math', () => {
  it('range 200–800 mỗi section', async () => {
    const user = userEvent.setup();
    await gotoOfflineInput(user, SAT);

    await user.type(screen.getByLabelText(/^Điểm Reading & Writing\*?$/), '150');
    await user.type(screen.getByLabelText(/^Điểm Math\*?$/), '740');
    await user.click(screen.getByRole('button', { name: 'Lưu điểm' }));
    expect(screen.getByText('Điểm Reading & Writing phải từ 200 đến 800')).toBeInTheDocument();

    await user.clear(screen.getByLabelText(/^Điểm Reading & Writing\*?$/));
    await user.type(screen.getByLabelText(/^Điểm Reading & Writing\*?$/), '700');
    expect(screen.getByText('1440')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Lưu điểm' }));
    expect(await screen.findByText('Đã lưu điểm bài làm giấy')).toBeInTheDocument();
  });
});

describe('SheetOfflineInputPage — final-test per skill', () => {
  it('4 skill 0–100, sai range chặn, đủ thì lưu + Quay lại về LOGIN', async () => {
    const user = userEvent.setup();
    await gotoOfflineInput(user, FINAL);

    expect(screen.getByLabelText(/^Điểm Reading\*?$/)).toBeInTheDocument();
    expect(screen.getByLabelText(/^Điểm Listening\*?$/)).toBeInTheDocument();
    expect(screen.getByLabelText(/^Điểm Writing\*?$/)).toBeInTheDocument();
    expect(screen.getByLabelText(/^Điểm Speaking\*?$/)).toBeInTheDocument();

    await user.type(screen.getByLabelText(/^Điểm Reading\*?$/), '120');
    await user.type(screen.getByLabelText(/^Điểm Listening\*?$/), '90');
    await user.type(screen.getByLabelText(/^Điểm Writing\*?$/), '80');
    await user.type(screen.getByLabelText(/^Điểm Speaking\*?$/), '70');
    await user.click(screen.getByRole('button', { name: 'Lưu điểm' }));
    expect(screen.getByText('Điểm Reading phải từ 0 đến 100')).toBeInTheDocument();

    // Quay lại → LOGIN (edge OFFLINE_INPUT → LOGIN)
    await user.click(screen.getByRole('button', { name: 'Quay lại' }));
    expect(await screen.findByLabelText(/^Mã đề thi/)).toBeInTheDocument();
  });
});
