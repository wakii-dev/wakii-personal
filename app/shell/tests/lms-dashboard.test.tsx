// LMS Dashboard Home — render từ fixture, fallback khi fetch fail, và render
// GIỐNG HỆT từ live data (một shape duy nhất). HomePage đi qua useLmsDashboard
// (react-query) → fetchLmsDashboard (ApiClient) — stub fetch tầng global như
// login.test.tsx (timeoutFetch bind lazy).
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { HomePage } from '../src/pages/my-classes/HomePage';
import { FIXTURE_LMS_DASHBOARD } from '../src/api/lms-fixtures';
import { fetchLmsDashboard } from '../src/api/lms';
import { makeStore } from '../src/auth/store';

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

const ENVELOPE_404 = {
  error: { code: 'NOT_FOUND', message: 'lms service not deployed yet', requestId: null, details: null },
};

/** Mount HomePage đầy đủ provider (redux + react-query + router). */
function renderHomePage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <Provider store={makeStore()}>
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={['/my-classes']}>
          <HomePage />
        </MemoryRouter>
      </QueryClientProvider>
    </Provider>,
  );
}

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  vi.unstubAllGlobals();
});

describe('useLmsDashboard — fallback fixture khi LMS service chưa có', () => {
  it('fetch 404 (service chưa deploy) → dữ liệu fixture, UI đầy đủ', async () => {
    const fetchMock = vi.fn((_input: RequestInfo | URL, _init?: RequestInit) =>
      Promise.resolve(jsonResponse(404, ENVELOPE_404)),
    );
    vi.stubGlobal('fetch', fetchMock);

    renderHomePage();

    // Đợi query settle → UI từ fixture (không skeleton)
    await waitFor(() => {
      expect(screen.getByText('IELTS 5.0 S1 (Thường)')).toBeInTheDocument();
    });
    expect(screen.getByText('Bạn đang theo học 1 khóa học')).toBeInTheDocument();
    expect(screen.getByText('Xem nhanh quá trình học của bạn')).toBeInTheDocument();
    expect(screen.getByText('Các nguồn tài nguyên khác')).toBeInTheDocument();
    expect(screen.getByText('DOL Dictionary')).toBeInTheDocument();
    // remind entrance form (fixture submittedEntranceForm=false)
    expect(screen.getByText('Nhắc nhở điền form')).toBeInTheDocument();
    expect(screen.getByText('Điền form')).toBeInTheDocument();
  });

  it('fetch lỗi mạng → vẫn render đầy đủ từ fixture', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new TypeError('Failed to fetch'))));

    renderHomePage();

    await waitFor(() => {
      expect(screen.getByText('IELTS 5.0 S1 (Thường)')).toBeInTheDocument();
    });
  });

  it('fetcher gọi đúng endpoint hợp đồng tương lai /api/lms/v1/dashboard', async () => {
    const fetchMock = vi.fn((_input: RequestInfo | URL, _init?: RequestInit) =>
      Promise.resolve(jsonResponse(404, ENVELOPE_404)),
    );
    vi.stubGlobal('fetch', fetchMock);

    renderHomePage();
    await waitFor(() => {
      expect(screen.getByText('IELTS 5.0 S1 (Thường)')).toBeInTheDocument();
    });
    const urls = fetchMock.mock.calls.map(([input]) => String(input));
    expect(urls).toContain('/api/lms/v1/dashboard');
  });
});

describe('LMS Dashboard Home — render từ live data (UI giống hệt fixture)', () => {
  it('fetch 200 → dữ liệu live hiển thị (số liệu live, không phải fixture)', async () => {
    const live = {
      ...FIXTURE_LMS_DASHBOARD,
      statistic: {
        ...FIXTURE_LMS_DASHBOARD.statistic,
        inProgressCoursesStatistics: {
          ...FIXTURE_LMS_DASHBOARD.statistic.inProgressCoursesStatistics,
          totalCourse: 2,
          presentAttendancePercentage: 100,
        },
      },
      inProgressCourseData: FIXTURE_LMS_DASHBOARD.inProgressCourseData.map((c) => ({
        ...c,
        personalizedCourseInfo: { courseName: 'IELTS 6.5 S2 (Live)' },
      })),
      reminder: { submittedEntranceForm: true, unSubmittedFeedbackCourse: null },
    };
    vi.stubGlobal(
      'fetch',
      vi.fn((_input: RequestInfo | URL, _init?: RequestInit) => Promise.resolve(jsonResponse(200, live))),
    );

    renderHomePage();

    await waitFor(() => {
      expect(screen.getByText('IELTS 6.5 S2 (Live)')).toBeInTheDocument();
    });
    expect(screen.getByText('Bạn đang theo học 2 khóa học')).toBeInTheDocument();
    expect(screen.getByText('100%')).toBeInTheDocument();
    // submittedEntranceForm=true + không feedback → KHÔNG render section remind
    expect(screen.queryByText('Nhắc nhở điền form')).not.toBeInTheDocument();
  });
});

describe('LMS Dashboard widgets — chi tiết từ fixture', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn((_input: RequestInfo | URL, _init?: RequestInit) =>
      Promise.resolve(jsonResponse(404, ENVELOPE_404)),
    ));
  });

  it('CourseCard in-progress: thống kê buổi đã học + tổng + tên khóa', async () => {
    renderHomePage();
    await waitFor(() => {
      expect(screen.getByText('IELTS 5.0 S1 (Thường)')).toBeInTheDocument();
    });
    // "Đã học được: 11+1 / 27" (11 standard + 1 extra / 27 total)
    const progressText = screen.getByText('Đã học được:').parentElement;
    expect(progressText).toHaveTextContent('11+1');
    expect(progressText).toHaveTextContent('/ 27');
  });

  it('SectionStudyProgress: 3 metric % (Attendance 92, Practice 64, Assignment 78) + completed stats', async () => {
    renderHomePage();
    await waitFor(() => {
      expect(screen.getByText('Attendance')).toBeInTheDocument();
    });
    expect(screen.getByText('92%')).toBeInTheDocument();
    expect(screen.getByText('64%')).toBeInTheDocument();
    expect(screen.getByText('78%')).toBeInTheDocument();
    expect(screen.getByText('Bạn có 1 khóa học sắp diễn ra')).toBeInTheDocument();
    expect(screen.getByText('Bạn đã học xong 1 khóa học')).toBeInTheDocument();
    expect(screen.getByText('Đi học')).toBeInTheDocument();
    expect(screen.getByText('27')).toBeInTheDocument(); // 27 buổi
  });

  it('Recommended course: từ level cao nhất đang học (5.0) → gợi ý 6.0', async () => {
    renderHomePage();
    await waitFor(() => {
      expect(screen.getByText('Khóa học gợi ý cho bạn')).toBeInTheDocument();
    });
    expect(screen.getByText('Tiếp theo khóa IELTS 5.0')).toBeInTheDocument();
    expect(screen.getByText('IELTS 6.0')).toBeInTheDocument();
    expect(screen.getByText('27 Buổi')).toBeInTheDocument();
  });

  it('Sidebar info: buổi học gần đây + profile % + khóa đang học %', async () => {
    renderHomePage();
    await waitFor(() => {
      expect(screen.getByText('Buổi học gần đây')).toBeInTheDocument();
    });
    expect(screen.getByText('Buổi 11')).toBeInTheDocument();
    expect(screen.getByText('Buổi 10')).toBeInTheDocument();
    expect(screen.getByText('Hoàn thành thông tin profile của bạn')).toBeInTheDocument();
    expect(screen.getByText('60%')).toBeInTheDocument();
    expect(screen.getByText(/Bạn đã học được 44% khóa học/)).toBeInTheDocument();
  });

  it('Header: user card từ LMS profile (fixture)', async () => {
    renderHomePage();
    await waitFor(() => {
      expect(screen.getByText('DOL')).toBeInTheDocument(); // wordmark
    });
    // avatar dropdown tồn tại (đăng xuất trong menu khi mở)
    expect(screen.getByTestId('lms-header-avatar-btn')).toBeInTheDocument();
  });
});

describe('fetchLmsDashboard — contract', () => {
  it('decode đúng envelope 200 → data nguyên vẹn', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(jsonResponse(200, FIXTURE_LMS_DASHBOARD))),
    );
    const data = await fetchLmsDashboard();
    expect(data).toEqual(FIXTURE_LMS_DASHBOARD);
  });

  it('404 → ném ApiError (hook sẽ bắt → fixture)', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(jsonResponse(404, ENVELOPE_404))),
    );
    await expect(fetchLmsDashboard()).rejects.toThrowError(/lms service not deployed yet/i);
  });
});
