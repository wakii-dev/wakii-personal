// Tests center-director console — port 1:1 doltech pages/center-director:
//   calendar · course-mgmt 4 listing · supply-class · course-detail (17 tab khung,
//   5 tab lõi). Pattern assignment.spec.tsx (MemoryRouter + ThemeProvider vì Drawer/
//   Popover của ui-kit). Data: src/data/center-*.ts mock — không fetch nên không stub.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it } from 'vitest';
import { ThemeProvider } from '../../theme.js';
import {
  CENTER_MENUS,
  CENTER_PORTED_SHEET_IDS,
  retrieveCenterMenuItems,
} from '../../data/center-menus.js';
import { CenterWorkspace, resolveCenterActiveKey } from './CenterWorkspace.js';
import { CalendarTab } from './CalendarTab.js';
import { CourseListing } from './CoursesTab.js';
import { SupplyClassTab } from './SupplyClassTab.js';
import { COURSE_DETAIL_TABS, CourseDetail } from './CourseDetail.js';

afterEach(() => {
  cleanup();
});

function renderWorkspaceAt(path: string, activeKey?: string) {
  return render(
    <ThemeProvider>
      <MemoryRouter initialEntries={[path]}>
        <CenterWorkspace {...(activeKey ? { activeKey } : {})} />
      </MemoryRouter>
    </ThemeProvider>,
  );
}

// ─── Menu tree (cd-cm-menu-items parity) ──────────────────────────────────────

describe('CenterWorkspace — menu tree port 1:1 cd-cm-menu-items', () => {
  it('đủ nhóm doltech + id mapping getLayout activeItem', () => {
    const ids = CENTER_MENUS.map((item) => item.id);
    expect(ids).toContain('calendar');
    expect(ids).toContain('khoa_hoc');
    expect(ids).toContain('cs_management');
    expect(ids).toContain('teacher_management');
    expect(ids).toContain('info_management');
    // leaf course-mgmt 4 trang + dạy thay + calendar được port
    expect(CENTER_PORTED_SHEET_IDS.has('calendar')).toBe(true);
    expect(CENTER_PORTED_SHEET_IDS.has('course_management_all_courses')).toBe(true);
    expect(CENTER_PORTED_SHEET_IDS.has('supply_session')).toBe(true);
    // retrieveCenterMenuItems mirror retrieveCdCmMenuItems (tìm sâu subs)
    expect(retrieveCenterMenuItems('course_management_upcoming', CENTER_MENUS)?.title).toBe(
      'Up-coming',
    );
    expect(retrieveCenterMenuItems('CHECK_LIST_TEMPLATE', CENTER_MENUS)?.title).toBe(
      'Checklist template',
    );
  });

  it('resolveCenterActiveKey map sub-route doltech → menu id', () => {
    expect(resolveCenterActiveKey('/center/course-management/calendar')).toBe('calendar');
    expect(resolveCenterActiveKey('/center/course-management/courses/in-progress')).toBe(
      'course_management_in_progress',
    );
    expect(resolveCenterActiveKey('/center/course-management/courses/supply-class')).toBe(
      'supply_session',
    );
    expect(resolveCenterActiveKey('/center')).toBe('course_management_all_courses');
  });
});

// ─── Shell (AdminCMCDLayoutStateful port) ─────────────────────────────────────

describe('CenterWorkspace — shell header + sider', () => {
  it('header page-info theo menu active + sider nhóm Khóa học render 1:1 label doltech', async () => {
    const user = userEvent.setup();
    renderWorkspaceAt('/center/course-management/courses/all');

    const header = screen.getByRole('banner');
    // title + description cùng text (doltech description = title)
    expect(within(header).getAllByText('All course (normal +lẻ)')).toHaveLength(2);

    const sider = screen.getByRole('navigation', { name: 'Sidebar teacher' });
    // group top-level doltech
    for (const groupTitle of ['Khóa học', 'Quản lý CS', 'Quản lý GV', 'Info management']) {
      expect(within(sider).getByText(groupTitle)).toBeInTheDocument();
    }
    // group-item 'Course mgmt.' click mở → 4 leaf listing + dạy thay (link doltech)
    await user.click(within(sider).getByText('Course mgmt.'));
    expect(within(sider).getAllByText('All course (normal +lẻ)').length).toBe(1); // leaf link
    expect(within(sider).getByText('Quản lý dạy thay')).toBeInTheDocument();
    expect(within(sider).getByText('Buổi extra cuối tuần')).toBeInTheDocument();
  });

  it('sheet chưa port → GapPage ghi gap (menu CS quản lý — worker cs-ops song song)', () => {
    renderWorkspaceAt('/center', 'cs_note');

    const note = screen.getByRole('note');
    expect(within(note).getByText('CS note')).toBeInTheDocument();
    expect(within(note).getByText(/sections\/cs-ops đang port/)).toBeInTheDocument();
  });
});

// ─── Calendar (CMCDCalendarMainContent port) ──────────────────────────────────

describe('CalendarTab — course-mgmt calendar (grid tuần/tháng teacher × slot)', () => {
  it('render range options verbatim doltech + grid teacher + event block', () => {
    render(
      <ThemeProvider>
        <MemoryRouter>
          <CalendarTab />
        </MemoryRouter>
      </ThemeProvider>,
    );

    const calendar = screen.getByTestId('cd-calendar');
    // HeaderDate toggle từng ngày + teacher SideHeaderGeneral (name + email + tổng buổi)
    expect(within(calendar).getAllByRole('button', { name: /T[2-7]|CN/ }).length).toBeGreaterThan(5);
    expect(within(calendar).getByText('GV Hoàng Nam')).toBeInTheDocument();
    expect(within(calendar).getByText('hoang.nam@doltech.vn')).toBeInTheDocument();
    expect(within(calendar).getByText('GV Minh Trang')).toBeInTheDocument();
    // ScheduleCell event (mock ngày mặc định có lịch)
    expect(within(calendar).getAllByText(/IELTS|TOEIC|S\/W/).length).toBeGreaterThan(0);
  });

  it('đổi range → grid render lại (dateList theo generateDateList doltech)', async () => {
    const user = userEvent.setup();
    render(
      <ThemeProvider>
        <MemoryRouter>
          <CalendarTab />
        </MemoryRouter>
      </ThemeProvider>,
    );

    // mặc định This month (deviation mock — xem CalendarTab) → đổi sang Next month
    await user.click(screen.getByRole('combobox', { name: 'Chọn khoảng thời gian lịch' }));
    await user.click(screen.getByRole('option', { name: 'Next month' }));
    // tháng có đủ 28-31 ngày header — grid re-render không crash
    const calendar = screen.getByTestId('cd-calendar');
    expect(within(calendar).getAllByRole('button', { name: /T[2-7]|CN/ }).length).toBeGreaterThan(
      27,
    );
  });

  it('click event block → Drawer chi tiết buổi (stand-in view-attendance route)', async () => {
    const user = userEvent.setup();
    render(
      <ThemeProvider>
        <MemoryRouter>
          <CalendarTab />
        </MemoryRouter>
      </ThemeProvider>,
    );
    await waitFor(() =>
      expect(screen.getAllByRole('button', { name: /^Xem buổi/ }).length).toBeGreaterThan(0),
    );

    await user.click(screen.getAllByRole('button', { name: /^Xem buổi/ })[0]);
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/Buổi \d+ — /)).toBeInTheDocument();
    expect(within(dialog).getAllByText(/Thời gian|Nơi học/).length).toBeGreaterThanOrEqual(2);
  });
});

// ─── Course listing (course-mgmt 4 trang) ─────────────────────────────────────

describe('CourseListing — course-mgmt listing (courseManagementListingColumnShared port)', () => {
  it('đủ cột doltech + row in-progress + lọc theo status trang', () => {
    render(
      <ThemeProvider>
        <MemoryRouter>
          <CourseListing status="IN_PROGRESS" />
        </MemoryRouter>
      </ThemeProvider>,
    );

    for (const header of [
      'Course name',
      'Status & progress',
      'Study type',
      'Course date',
      'Nơi học',
      'Publish status',
      'Syllabus Check',
      'Teacher check',
      'CS PHỤ TRÁCH',
      'Last modified',
    ]) {
      expect(screen.getByText(header)).toBeInTheDocument();
    }
    expect(screen.getByText('IELTS 6.0 Sơ Cấp — T3&T5 19:00')).toBeInTheDocument();
    // trang In-progress: completed row không render
    expect(screen.queryByText('IELTS 6.0 Sơ Cấp — CN 14:00')).not.toBeInTheDocument();
  });

  it('lọc Study type = Offline → chỉ khóa offline còn lại', async () => {
    const user = userEvent.setup();
    render(
      <ThemeProvider>
        <MemoryRouter>
          <CourseListing status="all" />
        </MemoryRouter>
      </ThemeProvider>,
    );

    await user.click(screen.getByRole('combobox', { name: 'Lọc Study type' }));
    await user.click(screen.getByRole('option', { name: 'Offline' }));

    expect(screen.getByText('IELTS 7.0 Cấp Tốc — Rolling')).toBeInTheDocument();
    expect(screen.queryByText('IELTS 6.0 Sơ Cấp — T3&T5 19:00')).not.toBeInTheDocument();
  });
});

// ─── Course detail (17 tab khung — 5 tab lõi port) ────────────────────────────

describe('CourseDetail — khung 17 sub-tab + 5 tab lõi (CenterDirectorCourseContainer port)', () => {
  it('đúng 17 sub-tab, 12 tab chưa port disabled + ghi gap', () => {
    render(
      <ThemeProvider>
        <MemoryRouter>
          <CourseDetail subClassKey="ielts60-t35-1900" onBack={() => {}} />
        </MemoryRouter>
      </ThemeProvider>,
    );

    expect(COURSE_DETAIL_TABS).toHaveLength(17);
    const tablist = screen.getByRole('tablist');
    expect(within(tablist).getAllByRole('tab')).toHaveLength(17);
    // tab lõi bấm được
    expect(within(tablist).getByRole('tab', { name: 'Course info' })).not.toBeDisabled();
    expect(within(tablist).getByRole('tab', { name: 'Buổi học' })).not.toBeDisabled();
    // tab gap disabled
    expect(within(tablist).getByRole('tab', { name: 'Syllabus homework' })).toBeDisabled();
    expect(within(tablist).getByRole('tab', { name: 'Red flag' })).toBeDisabled();
    expect(within(tablist).getByRole('tab', { name: 'Assignments' })).toBeDisabled();
  });

  it('tab Course info — OverviewSectionHeader + Thông tin chung (BlockCourseBasicInfo port)', () => {
    render(
      <ThemeProvider>
        <MemoryRouter>
          <CourseDetail subClassKey="ielts60-t35-1900" onBack={() => {}} />
        </MemoryRouter>
      </ThemeProvider>,
    );

    // header: Normal course - IELTS + tên course + status
    expect(screen.getByText('Normal course - IELTS')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'IELTS 6.0 Sơ Cấp — T3&T5 19:00' })).toBeInTheDocument();
    // BlockCourseBasicInfo labels 1:1
    for (const label of [
      'Level',
      'Group lớp',
      'Link zoom',
      'Nơi học',
      'Thời gian học',
      'Giờ học',
      'Số học viên',
      'Number of practices',
      'Number of assignments',
    ]) {
      expect(screen.getByText(label)).toBeInTheDocument();
    }
    expect(screen.getByText('Buổi học (2)')).toBeInTheDocument();
    expect(screen.getByText('CS OWNER')).toBeInTheDocument();
  });

  it('tab Buổi học + Attendance học viên + GV note + Quản lý học viên switch được', async () => {
    const user = userEvent.setup();
    render(
      <ThemeProvider>
        <MemoryRouter>
          <CourseDetail subClassKey="ielts60-t35-1900" onBack={() => {}} />
        </MemoryRouter>
      </ThemeProvider>,
    );

    await user.click(screen.getByRole('tab', { name: 'Buổi học' }));
    expect(screen.getByText('Buổi 8')).toBeInTheDocument();
    expect(screen.getByText('Buổi 11')).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Attendance học viên' }));
    let panel = within(screen.getByRole('tabpanel'));
    expect(panel.getByText('Nguyễn Văn An')).toBeInTheDocument();
    expect(panel.getAllByText('2/4 buổi').length).toBeGreaterThanOrEqual(1); // 2 DONE / 4 sessions

    await user.click(screen.getByRole('tab', { name: 'GV note HV trong khóa' }));
    expect(
      screen.getByText('Writing task 2 đạt band 6.5 — cần luyện coherence.'),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Quản lý học viên' }));
    panel = within(screen.getByRole('tabpanel'));
    expect(panel.getByText('HS-10241')).toBeInTheDocument();
    // TableExpectedStudent status cột 'STATUS' label REGISTRATION_STATUS_CONTENT
    expect(panel.getByText('Bảo lưu')).toBeInTheDocument();
  });

  it('row action View học viên → panel chi tiết + đóng được', async () => {
    const user = userEvent.setup();
    render(
      <ThemeProvider>
        <MemoryRouter>
          <CourseDetail subClassKey="ielts60-t35-1900" onBack={() => {}} />
        </MemoryRouter>
      </ThemeProvider>,
    );
    await user.click(screen.getByRole('tab', { name: 'Quản lý học viên' }));

    await user.click(screen.getByRole('button', { name: 'View học viên Trần Thị Bích' }));
    const dialog = screen.getByRole('dialog', { name: /Chi tiết học viên Trần Thị Bích/ });
    expect(within(dialog).getByText('HS-10242')).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: 'Đóng' }));
    await waitFor(() => expect(dialog).not.toBeInTheDocument());
  });
});

// ─── Supply class (Quản lý dạy thay) ──────────────────────────────────────────

describe('SupplyClassTab — Quản lý dạy thay (ListingCMCDManagementSupplyClass port)', () => {
  it('đủ 10 cột doltech + row dạy thay + flag BẤT THƯỜNG', () => {
    render(
      <ThemeProvider>
        <MemoryRouter>
          <SupplyClassTab />
        </MemoryRouter>
      </ThemeProvider>,
    );

    for (const header of [
      'Actual Syllabus code',
      'Course name',
      'Buổi học',
      'Type',
      'Điểm danh',
      'Teacher gốc',
      'Teacher Supply',
      'Checking',
      'Đúng so với projected',
      'Last updated',
    ]) {
      expect(screen.getByText(header)).toBeInTheDocument();
    }
    expect(screen.getByText('U3-L2 Vocabulary')).toBeInTheDocument();
    // Quang Linh: teacher gốc row 1 + supply row 3; Minh Trang: supply row 1 + gốc? (row 2 teacher gốc)
    expect(screen.getAllByText('GV Quang Linh').length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText('GV Minh Trang').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('BẤT THƯỜNG')).toBeInTheDocument();
    expect(screen.getByText('Sai GV điểm danh — cần check lại')).toBeInTheDocument();
  });

  it('row action View → Drawer chi tiết buổi dạy thay', async () => {
    const user = userEvent.setup();
    render(
      <ThemeProvider>
        <MemoryRouter>
          <SupplyClassTab />
        </MemoryRouter>
      </ThemeProvider>,
    );

    await user.click(screen.getByRole('button', { name: 'View buổi 8 TOEIC 500 Cấp Tốc — T7 14:00' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('U3-L2 Vocabulary')).toBeInTheDocument();
    expect(within(dialog).getAllByText('Dạy thay').length).toBeGreaterThanOrEqual(1);
  });
});
