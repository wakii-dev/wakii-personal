// LMS Course Detail shell — menu 24 MENU_KEY điều kiện theo resource types
// (parity useStudentCourseDetailMenu doltech), header, overview summary,
// placeholder per-menu, fixture fallback + live render (same pattern
// lms-dashboard.test.tsx — stub fetch tầng global).
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CourseDetailPage, CourseDetailRoute } from '../src/pages/my-classes/CourseDetailPage';
import {
  buildCourseDetailMenu,
  CourseDetailSider,
  MENU_KEY,
  MENU_LABELS,
} from '../src/components/lms-course-detail/CourseDetailSider';
import { MENU_PLACEHOLDER_SPECS } from '../src/components/lms-course-detail/PlaceholderPanel';
import { FIXTURE_COURSE_DETAIL } from '../src/api/lms-fixtures';
import { fetchCourseDetail, type LmsCourseDetail } from '../src/api/lms';

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

const ENVELOPE_404 = {
  error: { code: 'NOT_FOUND', message: 'lms service not deployed yet', requestId: null, details: null },
};

function stubFetch404() {
  vi.stubGlobal(
    'fetch',
    vi.fn((_input: RequestInfo | URL, _init?: RequestInit) => Promise.resolve(jsonResponse(404, ENVELOPE_404))),
  );
}

function renderPage(route = '/my-classes/courses/ielts-5.0-s1-hn-08') {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[route]}>
        <Routes>
          <Route path="/my-classes/courses/:courseId" element={<CourseDetailRoute />} />
          <Route path="*" element={<CourseDetailPage courseId="ielts-5.0-s1-hn-08" />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function renderSider(detail: LmsCourseDetail, menuKey: keyof typeof MENU_KEY = MENU_KEY.OVERVIEW) {
  return render(
    <MemoryRouter>
      <CourseDetailSider courseDetail={detail} activeMenuKey={menuKey} />
    </MemoryRouter>,
  );
}

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  vi.unstubAllGlobals();
});

// ─── MENU_KEY — 24 keys parity ────────────────────────────────────────────────

describe('MENU_KEY / MENU_LABELS — cấu trúc 24 keys (parity doltech)', () => {
  it('đủ 24 MENU_KEY đúng giá trị doltech', () => {
    expect(Object.keys(MENU_KEY)).toHaveLength(24);
    expect(Object.values(MENU_KEY)).toEqual([
      'OVERVIEW', 'ASSIGNMENT', 'TOEIC_ASSIGNMENT', 'EXERCISE', 'ATTENDANCE',
      'COURSE_INFO', 'FEEDBACK', 'HOMEWORK', 'FINAL_TEST', 'SAMPLE',
      'DICTATION', 'ONLINE_TEST', 'SAT_ONLINE_TEST', 'SAT_STATISTIC_TESTS',
      'TOEIC_ONLINE_TEST', 'VOCAB', 'AI_MOCK_TEST', 'ROADMAP', 'MEMORIES',
      'CERTIFICATION', 'MATERIAL', 'MENTAL_MODEL', 'VIRTUAL_EXAM', 'EXTRA_CLASS',
    ]);
  });

  it('mỗi MENU_KEY có nhãn + đặc tả placeholder (không tab mồ côi)', () => {
    for (const key of Object.values(MENU_KEY)) {
      expect(MENU_LABELS[key]).toBeTruthy();
      expect(MENU_PLACEHOLDER_SPECS[key].features.length).toBeGreaterThan(0);
      expect(MENU_PLACEHOLDER_SPECS[key].specPath).toMatch(/doltech|course-detail|my-classes|syllabus/);
    }
  });

  it('nhãn 1:1 doltech (sample)', () => {
    expect(MENU_LABELS[MENU_KEY.ATTENDANCE]).toBe('Attendance & summary');
    expect(MENU_LABELS[MENU_KEY.HOMEWORK]).toBe('Syllabus');
    expect(MENU_LABELS[MENU_KEY.MATERIAL]).toBe('Materials - Video, Blog, PDF');
    expect(MENU_LABELS[MENU_KEY.ROADMAP]).toBe('Roadmap cá nhân hóa');
    expect(MENU_LABELS[MENU_KEY.MEMORIES]).toBe('Kỷ yếu');
    expect(MENU_LABELS[MENU_KEY.VIRTUAL_EXAM]).toBe('Phòng thi ảo');
    expect(MENU_LABELS[MENU_KEY.FEEDBACK]).toBe('Feedback khóa học');
  });
});

// ─── buildCourseDetailMenu — điều kiện theo resource types (fixture IELTS) ────

describe('buildCourseDetailMenu — IELTS fixture (IeltsSyllabusResourceTypes)', () => {
  const groups = buildCourseDetailMenu(FIXTURE_COURSE_DETAIL, { menuKey: MENU_KEY.OVERVIEW });

  it('3 nhóm NONE / EXERCISES / STATS với tiêu đề doltech', () => {
    expect(groups.map((g) => g.id)).toEqual(['NONE', 'EXERCISES', 'STATS']);
    expect(groups[1].title).toBe('BÀI TẬP TRONG KHOÁ');
    expect(groups[2].title).toBe('THỐNG KÊ KHOÁ');
  });

  it('nhóm NONE: Overview + Syllabus (12 tuần) + Attendance & summary', () => {
    const keys = groups[0].items.map((i) => i.key);
    expect(keys).toEqual(['OVERVIEW', 'HOMEWORK', 'ATTENDANCE']);
    const homework = groups[0].items[1];
    expect(homework.type).toBe('group');
    expect(homework.groups).toHaveLength(12);
    expect(homework.groups?.[0]).toMatchObject({ weekKey: 'week-01', label: expect.stringContaining('Tuần 1') });
    expect(groups[0].items[2].subText).toBe('Kèm summary mỗi buổi học');
  });

  it('nhánh EXERCISES — items theo resource types IELTS', () => {
    expect(groups[1].items.map((i) => i.key)).toEqual([
      'ASSIGNMENT', 'ONLINE_TEST', 'DICTATION', 'VOCAB', 'EXERCISE', 'SAMPLE',
      'AI_MOCK_TEST', 'MENTAL_MODEL', 'MATERIAL', 'VIRTUAL_EXAM', 'ROADMAP',
    ]);
  });

  it('nhánh STATS — IELTS có Extra class, không có Thống kê SAT Tests', () => {
    expect(groups[2].items.map((i) => i.key)).toEqual([
      'FINAL_TEST', 'MEMORIES', 'CERTIFICATION', 'FEEDBACK', 'COURSE_INFO', 'EXTRA_CLASS',
    ]);
  });

  it('path 1:1 routing doltech (/my-classes/:courseId/...)', () => {
    const byKey = groups.flatMap((g) => g.items).find((i) => i.key === MENU_KEY.VOCAB);
    expect(byKey?.path).toBe('/my-classes/ielts-5.0-s1-hn-08/vocab');
    const homework = groups[0].items[1];
    expect(homework.groups?.[5].path).toBe('/my-classes/ielts-5.0-s1-hn-08/syllabus/week-06');
  });
});

// ─── buildCourseDetailMenu — điều kiện SAT / TOEIC ─────────────────────────────

function makeDetail(overrides: {
  program: string;
  skill?: string;
  resourceTypes: LmsCourseDetail['courseInfo']['syllabusResourceTypes'];
}): LmsCourseDetail {
  return {
    ...FIXTURE_COURSE_DETAIL,
    courseId: `course-${overrides.program.toLowerCase()}`,
    courseInfo: {
      ...FIXTURE_COURSE_DETAIL.courseInfo,
      syllabusResourceTypes: overrides.resourceTypes,
      opDataCourseInfo: {
        ...FIXTURE_COURSE_DETAIL.courseInfo.opDataCourseInfo,
        program: overrides.program,
      },
      opDataSubClassId: {
        ...FIXTURE_COURSE_DETAIL.courseInfo.opDataSubClassId,
        skill: overrides.skill,
      },
    },
  };
}

describe('buildCourseDetailMenu — điều kiện program (SAT / TOEIC WS)', () => {
  it('SAT: SAT online test + Thống kê SAT Tests, không Extra class', () => {
    const groups = buildCourseDetailMenu(
      makeDetail({
        program: 'SAT',
        resourceTypes: ['SAT_FULL_TEST', 'SAT_MODULE_TEST', 'VOCAB_SET', 'MATERIAL', 'EXERCISE', 'MENTAL_MODEL'],
      }),
      { menuKey: MENU_KEY.OVERVIEW },
    );
    expect(groups[1].items.map((i) => i.key)).toEqual(['SAT_ONLINE_TEST', 'VOCAB', 'EXERCISE', 'MENTAL_MODEL', 'MATERIAL', 'ROADMAP']);
    expect(groups[2].items.map((i) => i.key)).toEqual([
      'FINAL_TEST', 'SAT_STATISTIC_TESTS', 'MEMORIES', 'CERTIFICATION', 'FEEDBACK', 'COURSE_INFO',
    ]);
  });

  it('TOEIC skill WS: TOEIC online test có, Final Test ẩn (isToeicWS)', () => {
    const groups = buildCourseDetailMenu(
      makeDetail({
        program: 'TOEIC',
        skill: 'WS',
        resourceTypes: ['TOEIC_ASSIGNMENT', 'TOEIC_FULL_TEST', 'VOCAB_SET'],
      }),
      { menuKey: MENU_KEY.OVERVIEW },
    );
    expect(groups[1].items.map((i) => i.key)).toEqual([
      'TOEIC_ASSIGNMENT', 'TOEIC_ONLINE_TEST', 'VOCAB', 'ROADMAP',
    ]);
    expect(groups[2].items.map((i) => i.key)).toEqual([
      'MEMORIES', 'CERTIFICATION', 'FEEDBACK', 'COURSE_INFO',
    ]);
  });
});

// ─── Sider render ──────────────────────────────────────────────────────────────

describe('CourseDetailSider — render + expandable Syllabus', () => {
  it('render nhóm + item đúng testid, active Overview', () => {
    renderSider(FIXTURE_COURSE_DETAIL);
    expect(screen.getByTestId('course-menu-group-NONE')).toBeInTheDocument();
    expect(screen.getByTestId('course-menu-group-title-EXERCISES')).toHaveTextContent('BÀI TẬP TRONG KHOÁ');
    expect(screen.getByTestId('course-menu-group-title-STATS')).toHaveTextContent('THỐNG KÊ KHOÁ');
    expect(screen.getByTestId('course-menu-item-OVERVIEW')).toHaveAttribute('aria-current', 'true');
    expect(screen.getByTestId('course-menu-item-VOCAB')).toBeInTheDocument();
    expect(screen.getByTestId('course-menu-item-AI_MOCK_TEST')).toBeInTheDocument();
    // TOEIC/SAT items không render trên khóa IELTS
    expect(screen.queryByTestId('course-menu-item-TOEIC_ONLINE_TEST')).not.toBeInTheDocument();
    expect(screen.queryByTestId('course-menu-item-SAT_ONLINE_TEST')).not.toBeInTheDocument();
  });

  it('Syllabus expand: click mở 12 tuần, click tuần → onselect week', async () => {
    const selected: { menuKey: string; weekKey?: string }[] = [];
    render(
      <MemoryRouter>
        <CourseDetailSider
          courseDetail={FIXTURE_COURSE_DETAIL}
          activeMenuKey={MENU_KEY.OVERVIEW}
          onSelect={(s) => selected.push(s)}
        />
      </MemoryRouter>,
    );
    // đóng mặc định (không active) → tuần chưa hiện
    expect(screen.queryByTestId('course-menu-item-week-01')).not.toBeInTheDocument();
    await userEvent.setup().click(screen.getByTestId('course-menu-item-HOMEWORK'));
    expect(screen.getByTestId('course-menu-item-week-01')).toBeInTheDocument();
    expect(screen.getAllByText(/Tuần \d+/).length).toBeGreaterThanOrEqual(12);
    await userEvent.setup().click(screen.getByTestId('course-menu-item-week-07'));
    expect(selected.at(-1)).toEqual({ menuKey: 'HOMEWORK', weekKey: 'week-07' });
  });
});

// ─── Trang đầy đủ — fixture fallback + overview + placeholder ─────────────────

describe('CourseDetailPage — fixture fallback (LMS service chưa có)', () => {
  it('fetch 404 → render đầy đủ từ fixture: header + sider + overview', async () => {
    stubFetch404();
    renderPage();

    await waitFor(() => {
      expect(screen.getByTestId('overview-course-name')).toHaveTextContent('IELTS 5.0 S1 (Thường)');
    });
    // header: tên khóa + nút back
    expect(screen.getByTestId('course-detail-back-btn')).toBeInTheDocument();
    expect(screen.getByTestId('course-detail-menu-btn')).toBeInTheDocument();
    // menu sider: item điều kiện IELTS
    expect(screen.getByTestId('course-menu-item-EXTRA_CLASS')).toBeInTheDocument();
    // overview summary: trạng thái + thống kê + lịch
    expect(screen.getByTestId('overview-course-status')).toHaveTextContent('In progress');
    expect(screen.getByText('Your classmates')).toBeInTheDocument();
    expect(screen.getByText('Course duration')).toBeInTheDocument();
    expect(screen.getByText('Teachers')).toBeInTheDocument();
    expect(screen.getByText('Nguyễn Thị B')).toBeInTheDocument();
    expect(screen.getByText('Start: 2026-09-14')).toBeInTheDocument();
    expect(screen.getByText('Buổi tiếp theo')).toBeInTheDocument();
    expect(screen.getByText(/2026-11-02/)).toBeInTheDocument();
  });

  it('click menu Vocabulary → placeholder liệt kê learning-vocab 7 modes', async () => {
    stubFetch404();
    renderPage();
    await waitFor(() => {
      expect(screen.getByTestId('overview-course-name')).toBeInTheDocument();
    });

    await userEvent.setup().click(screen.getByTestId('course-menu-item-VOCAB'));
    const placeholder = screen.getByTestId('placeholder-panel-VOCAB');
    expect(placeholder).toBeInTheDocument();
    expect(within(placeholder).getByText('Vocabulary')).toBeInTheDocument();
    expect(within(placeholder).getByText(/learning-vocab 7 modes/)).toBeInTheDocument();
    // overview đã thay bằng placeholder
    expect(screen.queryByTestId('overview-course-status')).not.toBeInTheDocument();
  });

  it('Syllabus tab: expand + chọn tuần → placeholder hiện tên tuần', async () => {
    stubFetch404();
    renderPage('/my-classes/courses/ielts-5.0-s1-hn-08?menu=HOMEWORK');
    // ?menu=HOMEWORK → body là placeholder Syllabus (không phải overview)
    await waitFor(() => {
      expect(screen.getByTestId('placeholder-panel-HOMEWORK')).toBeInTheDocument();
    });
    expect(screen.getByTestId('placeholder-week-name')).toHaveTextContent('Tuần 1');
  });
});

describe('CourseDetailPage — live data (fetch 200, UI giống hệt fixture)', () => {
  it('fetch 200 → dữ liệu live hiển thị (tên khóa live)', async () => {
    const live: LmsCourseDetail = {
      ...FIXTURE_COURSE_DETAIL,
      courseInfo: {
        ...FIXTURE_COURSE_DETAIL.courseInfo,
        correctCourseName: 'IELTS 6.5 S2 (Live)',
      },
    };
    vi.stubGlobal(
      'fetch',
      vi.fn((_input: RequestInfo | URL, _init?: RequestInit) => Promise.resolve(jsonResponse(200, live))),
    );
    renderPage();
    await waitFor(() => {
      expect(screen.getByTestId('overview-course-name')).toHaveTextContent('IELTS 6.5 S2 (Live)');
    });
  });
});

// ─── fetchCourseDetail — contract ──────────────────────────────────────────────

describe('fetchCourseDetail — contract', () => {
  it('GET /api/lms/v1/courses/:courseId/detail, decode envelope 200 nguyên vẹn', async () => {
    const fetchMock = vi.fn((_input: RequestInfo | URL, _init?: RequestInit) =>
      Promise.resolve(jsonResponse(200, FIXTURE_COURSE_DETAIL)),
    );
    vi.stubGlobal('fetch', fetchMock);

    const data = await fetchCourseDetail('ielts-5.0-s1-hn-08');
    expect(data).toEqual(FIXTURE_COURSE_DETAIL);
    expect(String(fetchMock.mock.calls[0][0])).toBe('/api/lms/v1/courses/ielts-5.0-s1-hn-08/detail');
  });

  it('404 → ném ApiError (hook sẽ bắt → fixture)', async () => {
    stubFetch404();
    await expect(fetchCourseDetail('ielts-5.0-s1-hn-08')).rejects.toThrowError(
      /lms service not deployed yet/i,
    );
  });
});
