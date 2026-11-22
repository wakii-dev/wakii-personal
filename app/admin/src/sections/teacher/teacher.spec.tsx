// Tests teacher workspace shell — port 1:1 doltech AdminTeacherLayoutStateful
// (HeaderTeacher + SidebarTeacher) + TeacherHomeTemplate 5 widget sections.
// Spec: doltech libs/modules/src/lib/course-app-sheet/
//   container/AdminTeacherLayoutStateful.tsx
//   teacher/detail/menu/teacher-menu-items.tsx (labels tiếng Việt giữ nguyên)
//   teacher/detail/pages/home/ (TeacherHomeMainContent widgets)
// Data: live-first GET /api/lms/v1/teacher/home — fetch fail → FIXTURE_TEACHER_HOME
// (same pattern app/shell/src/api/lms.ts).
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TeacherWorkspace } from './TeacherWorkspace.js';
import { FIXTURE_TEACHER_HOME, TEACHER_MENUS, retrieveTeacherMenuItems } from './fixture.js';

function renderWorkspace() {
  return render(
    <MemoryRouter initialEntries={['/teacher']}>
      <TeacherWorkspace />
    </MemoryRouter>,
  );
}

/** fetch luôn fail → hook rơi về FIXTURE_TEACHER_HOME (LMS service chưa có ở wakii). */
function stubFetchFail() {
  vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('LMS service not available'))));
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('TeacherWorkspace — sider: menu labels 1:1 doltech spec', () => {
  it('renders top-level menu + group "Khóa học" group-items (group mở sẵn)', async () => {
    stubFetchFail();
    renderWorkspace();

    const sider = screen.getByRole('navigation', { name: 'Sidebar teacher' });
    // top-level links
    expect(within(sider).getByText('Home')).toBeInTheDocument();
    expect(within(sider).getByText('Calendar')).toBeInTheDocument();
    expect(within(sider).getByText('Log work')).toBeInTheDocument();
    // top-level groups
    expect(within(sider).getByText('Khóa học')).toBeInTheDocument();
    expect(within(sider).getByText('Thống kê')).toBeInTheDocument();
    // sub của group "Thống kê" (GroupLink mở sẵn)
    expect(within(sider).getByText('Thống kê dạy IELTS')).toBeInTheDocument();
    // group-items dưới "Khóa học"
    for (const label of [
      'Course mgmt.',
      'Attendance mgmt.',
      'Extra assignment',
      'Ticket management',
      'Assignment IELTS',
      'Final test IELTS',
      'Feedback mgmt.',
      'Teacher note HV',
      'Quản lý dạy thay',
      'Quản lý học viên',
      'Quản lý tiền phạt',
      'Quản lý tiền thưởng',
      'Buổi extra cuối tuần',
    ]) {
      expect(within(sider).getByText(label)).toBeInTheDocument();
    }
  });

  it('mở "Course mgmt." → 4 listing links (All course / In-progress / Up-coming / Completed)', async () => {
    const user = userEvent.setup();
    stubFetchFail();
    renderWorkspace();

    await user.click(screen.getByText('Course mgmt.'));
    expect(screen.getByText('All course (normal +lẻ)')).toBeInTheDocument();
    expect(screen.getByText('In-progress')).toBeInTheDocument();
    expect(screen.getByText('Up-coming')).toBeInTheDocument();
    expect(screen.getByText('Completed')).toBeInTheDocument();
  });

  it('mở "Extra assignment" → đủ 6 link con', async () => {
    const user = userEvent.setup();
    stubFetchFail();
    renderWorkspace();

    await user.click(screen.getByText('Extra assignment'));
    for (const label of [
      'Bài HV chờ chấm',
      'Bài HV bị trả lại',
      'Bài đã chấm của tôi',
      'Bài đang chấm của tôi',
      'Tất cả bài tập',
      'Quản lý teacher',
    ]) {
      expect(screen.getByText(label)).toBeInTheDocument();
    }
  });

  it('mở "Ticket management" → Ticket riêng của GV', async () => {
    const user = userEvent.setup();
    stubFetchFail();
    renderWorkspace();

    await user.click(screen.getByText('Ticket management'));
    expect(screen.getAllByText('Ticket riêng của GV').length).toBeGreaterThanOrEqual(2); // menu + home widget
  });

  it('mở "Assignment IELTS" → đủ 9 link con (Tổng quan…Quản lý deadline)', async () => {
    const user = userEvent.setup();
    stubFetchFail();
    renderWorkspace();

    await user.click(screen.getByText('Assignment IELTS'));
    for (const label of [
      'Tổng quan',
      'Bài HV bị trả lại',
      'Bài chờ duyệt',
      'Bài đã duyệt',
      'Tất cả bài assignment',
      'Quản lý TA',
      'Quản lý theo course',
      'Quản lý deadline',
    ]) {
      expect(screen.getByText(label)).toBeInTheDocument();
    }
  });

  it('mở "Final test IELTS" → đủ 10 link con (Tổng quan…Quản lý theo course)', async () => {
    const user = userEvent.setup();
    stubFetchFail();
    renderWorkspace();

    await user.click(screen.getByText('Final test IELTS'));
    for (const label of [
      'Tổng quan',
      'Bài HV chờ chấm',
      'Bài học viên bị trả lại',
      'Bài đang chấm lớp của tôi',
      'Bài đã chấm lớp của tôi',
      'Tất cả bài test lớp của tôi',
      'Tất cả bài test',
      'Quản lý TA',
      'Quản lý theo course',
    ]) {
      expect(screen.getByText(label)).toBeInTheDocument();
    }
    // 'Quản lý teacher' xuất hiện ở cả Extra assignment + Assignment IELTS + Final test —
    // chưa mở 2 nhóm kia nên chỉ 1 ở đây
    expect(screen.getAllByText('Quản lý teacher')).toHaveLength(1);
  });

  it('menu data: đúng ids/paths doltech (home / calendar / logwork / thống kê)', () => {
    expect(TEACHER_MENUS.map((m) => m.id)).toEqual([
      'home',
      'calendar',
      'log_work',
      'khoa_hoc',
      'separator',
      'thong_ke',
    ]);
    const khoaHoc = TEACHER_MENUS.find((m) => m.id === 'khoa_hoc');
    expect(khoaHoc?.subs?.map((s) => s.id)).toEqual([
      'course_management',
      'attendance_mgmt',
      'EXTRA_ASSIGNMENT',
      'ticket_management',
      'assignment_management',
      'khoa_hoc_course_mgmt',
      'feedback_mgmt',
      'teacher_note_hv',
      'quan_ly_day_thay',
      'quan_ly_hoc_vien',
      'penalty_management',
      'reward_management',
      'teacher_extra_weekend_listing',
    ]);
    expect(retrieveTeacherMenuItems('home', TEACHER_MENUS)?.path).toBe('/home');
    expect(retrieveTeacherMenuItems('thong_ke_ielts_statistic', TEACHER_MENUS)?.title).toBe(
      'Thống kê dạy IELTS',
    );
  });
});

describe('TeacherWorkspace — home: 5 widget sections từ fixture', () => {
  it('fetch fail → fallback fixture (data-source=fixture) và render đủ 5 widget', async () => {
    stubFetchFail();
    renderWorkspace();

    const home = await screen.findByTestId('teacher-home');
    await waitFor(() => expect(home).toHaveAttribute('data-source', 'fixture'));

    // 3 nhóm LayoutExpandCollapse (title doltech giữ nguyên, kèm 'daily tasks')
    expect(screen.getByText('Quá trình dạy')).toBeInTheDocument();
    expect(screen.getByText('Chấm bài')).toBeInTheDocument();
    expect(screen.getByText('daily tasks')).toBeInTheDocument();

    // ① 7-day schedule strip — BoxNextLesson
    expect(screen.getByText('Buổi dạy tiếp theo trong 7 ngày')).toBeInTheDocument();
    expect(screen.getByText('29/10 -> 04/11')).toBeInTheDocument();
    expect(screen.getByText('Today')).toBeInTheDocument();
    expect(screen.getAllByText('18:30 - 20:30').length).toBeGreaterThanOrEqual(2); // hôm nay + 30/10 + 03/11
    expect(screen.getByText('19:00 - 21:00')).toBeInTheDocument();
    expect(screen.getByText('09:00 - 11:00')).toBeInTheDocument();
    expect(screen.getByText('9 buổi')).toBeInTheDocument();

    // ② Tasks due — QuickBoxAssignmentTracking
    expect(screen.getAllByText('Assignment cần duyệt').length).toBeGreaterThanOrEqual(2); // BoxHeader desc + footer link
    expect(screen.getByText('Nguyễn Văn An')).toBeInTheDocument();
    expect(screen.getByText('IELTS Writing Task 2 — Essay 3')).toBeInTheDocument();
    expect(screen.getByText('Chấm xong')).toBeInTheDocument();
    expect(screen.getAllByText('Chờ duyệt').length).toBeGreaterThanOrEqual(2); // stat + status MARKED

    // ③ Attendance due — QuickBoxAttendanceTracking
    expect(screen.getByText('Điểm danh cần hoàn thành')).toBeInTheDocument();
    expect(screen.getAllByText('Chưa điểm danh').length).toBeGreaterThanOrEqual(2); // stat + row NOT_CHECKED
    expect(screen.getAllByText('Trễ điểm danh').length).toBeGreaterThanOrEqual(2); // stat + row LATE
    expect(screen.getAllByText('IELTS 6.0 Sơ Cấp — T3&T5 19:00').length).toBeGreaterThanOrEqual(2); // attendance + ticket rows
    expect(screen.getByText('Buổi cần điểm danh')).toBeInTheDocument();

    // ④ Tickets — QuickBoxTeacherTicketTracking
    expect(screen.getByText('Ticket của bạn đến hạn cần làm')).toBeInTheDocument();
    expect(screen.getByText('Trong hạn')).toBeInTheDocument();
    expect(screen.getByText('Hôm nay')).toBeInTheDocument();
    expect(screen.getByText('Trễ hạn')).toBeInTheDocument();
    expect(screen.getByText('Gửi tài liệu')).toBeInTheDocument();

    // ⑤ Marking stats — QuickBoxFinalTestTracking
    expect(screen.getAllByText('Final test cần chấm').length).toBeGreaterThanOrEqual(2); // BoxHeader desc + footer link
    expect(screen.getByText('Trần Thị Bích')).toBeInTheDocument();
    expect(screen.getByText('IELTS Final Test — Full 4 skills')).toBeInTheDocument();
    expect(screen.getByText('NỘP')).toBeInTheDocument();
    expect(screen.getByText('Kĩ năng')).toBeInTheDocument();
  });

  it('fetch OK → live data (data-source=live) render từ payload', async () => {
    const live = structuredClone(FIXTURE_TEACHER_HOME);
    live.schedulesWithinNext7Days.content[0].startTime = '07:00';
    live.schedulesWithinNext7Days.content[0].endTime = '09:00';
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve(
          new Response(JSON.stringify(live), { status: 200, headers: { 'Content-Type': 'application/json' } }),
        ),
      ) as unknown as typeof fetch,
    );
    renderWorkspace();

    const home = await screen.findByTestId('teacher-home');
    await waitFor(() => expect(home).toHaveAttribute('data-source', 'live'));
    expect(screen.getByText('07:00 - 09:00')).toBeInTheDocument();
  });
});

describe('TeacherWorkspace — header (HeaderTeacher port)', () => {
  it('hiện active item title + description + logo + Đăng xuất', async () => {
    stubFetchFail();
    renderWorkspace();

    const header = screen.getByRole('banner');
    // activeItem home: title 'Home' + description 'Home' (doltech description='Home')
    expect(within(header).getAllByText('Home')).toHaveLength(2);
    const logo = within(header).getByRole('img', { name: 'logo' });
    expect(logo).toBeInTheDocument();
    expect(within(header).getByLabelText('Thông báo')).toBeInTheDocument();
    expect(within(header).getByText('Đăng xuất')).toBeInTheDocument();
  });
});
