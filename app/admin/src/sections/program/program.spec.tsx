// Tests program-director console — port 1:1 doltech pages/program-director:
//   course-mgmt 4 listing · teacher-reward · teacher-penalty · course-review.
// Pattern center.spec.tsx / assignment.spec.tsx (MemoryRouter + ThemeProvider).
// Data: src/data/program-*.ts mock — không fetch nên không stub.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it } from 'vitest';
import { ThemeProvider } from '../../theme.js';
import {
  PROGRAM_MENUS,
  PROGRAM_PORTED_SHEET_IDS,
  retrieveProgramMenuItems,
} from '../../data/program-menus.js';
import { ProgramWorkspace, resolveProgramActiveKey } from './ProgramWorkspace.js';
import { CourseReviewTab, PenaltyTab, RewardTab } from './ProgramTabs.js';

afterEach(() => {
  cleanup();
});

function renderWorkspaceAt(path: string, activeKey?: string) {
  return render(
    <ThemeProvider>
      <MemoryRouter initialEntries={[path]}>
        <ProgramWorkspace {...(activeKey ? { activeKey } : {})} />
      </MemoryRouter>
    </ThemeProvider>,
  );
}

// ─── Menu tree (useProgramDirectorMenu parity) ────────────────────────────────

describe('ProgramWorkspace — menu tree port 1:1 programDirectorMenu', () => {
  it('đủ 10 item top-level doltech + id giữ nguyên', () => {
    const ids = PROGRAM_MENUS.map((item) => item.id);
    expect(ids).toEqual([
      'PD_SYLLABUS_MANA',
      'PD_TEACHER_MANAGEMENT',
      'PD_ASSIGNMENT_MANAGEMENT',
      'PD_FINAL_MANAGEMENT',
      'PD_COURSE_MANAGEMENT',
      'PD_LOG_WORK',
      'PD_TEACHER_PROGRESS_MANAGEMENT',
      'PD_TEACHER_PENALTY',
      'PD_COURSE_REWARD',
      'PROGRAM_DIRECTOR_VIDEO_MENU',
    ]);
    // sheet port đủ: 4 course-mgmt + penalty + review + reward
    expect([...PROGRAM_PORTED_SHEET_IDS].sort()).toEqual([
      'ALL_COURSES',
      'COMPLETED_COURSES',
      'IN_PROGRESS_COURSES',
      'PD_COURSE_REVIEW',
      'PD_TEACHER_PENALTY',
      'PD_TEACHER_REWARD',
      'UPCOMING_COURSES',
    ]);
    expect(retrieveProgramMenuItems('PD_TEACHER_REWARD', PROGRAM_MENUS)?.title).toBe(
      'Tiền thưởng giáo viên',
    );
  });

  it('resolveProgramActiveKey map sub-route doltech → menu id', () => {
    expect(resolveProgramActiveKey('/program/course-mgmt/in-progress')).toBe('IN_PROGRESS_COURSES');
    expect(resolveProgramActiveKey('/program/teacher-penalty')).toBe('PD_TEACHER_PENALTY');
    expect(resolveProgramActiveKey('/program/course-review')).toBe('PD_COURSE_REVIEW');
    expect(resolveProgramActiveKey('/program')).toBe('PD_TEACHER_REWARD');
  });
});

// ─── Shell ────────────────────────────────────────────────────────────────────

describe('ProgramWorkspace — shell header + sider', () => {
  it('header page-info theo menu active + sider nhóm 1:1 label doltech', async () => {
    const user = userEvent.setup();
    renderWorkspaceAt('/program/teacher-reward');

    const header = screen.getByRole('banner');
    // title + description cùng text (doltech description = title)
    expect(within(header).getAllByText('Tiền thưởng giáo viên')).toHaveLength(2);

    const sider = screen.getByRole('navigation', { name: 'Sidebar teacher' });
    for (const groupTitle of [
      'Syllabus mgmt.',
      'Quản lý GV',
      'Assignment',
      'Final test IELTS',
      'Course mgmt.',
      'Thưởng khóa học',
    ]) {
      expect(within(sider).getByText(groupTitle)).toBeInTheDocument();
    }
    // group mở sẵn (GroupLink expanded mặc định) — leaf reward + penalty link hiển thị
    expect(within(sider).getByText('Đánh giá khóa học')).toBeInTheDocument();
    expect(within(sider).getByText('Tiền phạt giáo viên')).toBeInTheDocument();
  });

  it('sheet chưa port → GapPage ghi gap (quản lý tiến độ GV)', () => {
    renderWorkspaceAt('/program', 'PD_TEACHER_PROGRESS_MANAGEMENT');

    const note = screen.getByRole('note');
    expect(within(note).getByText('Quản lý tiến độ GV')).toBeInTheDocument();
    expect(within(note).getByText(/teacher-progress-management/)).toBeInTheDocument();
  });
});

// ─── Course mgmt listing (PD tái dùng CourseListing — parity doltech shared) ──

describe('ProgramWorkspace — Course mgmt (PageAdminListCourseInProgress viewMode PD port)', () => {
  it('listing in-progress render cột shared + row', () => {
    renderWorkspaceAt('/program/course-mgmt/in-progress');

    expect(screen.getByText('Course name')).toBeInTheDocument();
    expect(screen.getByText('Status & progress')).toBeInTheDocument();
    expect(screen.getByText('IELTS 6.0 Sơ Cấp — T3&T5 19:00')).toBeInTheDocument();
    expect(screen.queryByText('IELTS 6.0 Sơ Cấp — CN 14:00')).not.toBeInTheDocument();
  });
});

// ─── Tiền thưởng giáo viên (TeacherRewardListing port) ────────────────────────

describe('RewardTab — Tiền thưởng giáo viên', () => {
  it('đủ cột doltech + row teacher + tổng bonus', () => {
    render(
      <ThemeProvider>
        <MemoryRouter>
          <RewardTab />
        </MemoryRouter>
      </ThemeProvider>,
    );

    for (const header of [
      'N.',
      'teacher',
      'khóa normal đã dạy',
      'khóa rolling đã dạy',
      'khóa normal đã đánh giá',
      'khóa rolling đã đánh giá',
      'tổng bonus',
    ]) {
      expect(screen.getByText(header)).toBeInTheDocument();
    }
    expect(screen.getByText('GV Hoàng Nam')).toBeInTheDocument();
    expect(screen.getByText('hoang.nam@doltech.vn')).toBeInTheDocument();
    expect(screen.getByText('3.450.000')).toBeInTheDocument(); // tổng bonus tu-001
    expect(screen.getByText('450.000')).toBeInTheDocument(); // tu-004
  });

  it('row action View → Drawer chi tiết thưởng + đóng được', async () => {
    const user = userEvent.setup();
    render(
      <ThemeProvider>
        <MemoryRouter>
          <RewardTab />
        </MemoryRouter>
      </ThemeProvider>,
    );

    await user.click(screen.getByRole('button', { name: 'View thưởng GV Quang Linh' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Tiền thưởng — GV Quang Linh')).toBeInTheDocument();
    expect(within(dialog).getByText('1.100.000')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Đóng' }));
    await waitFor(() => expect(dialog.className).toContain('bp-slide-out-right'));
  });
});

// ─── Tiền phạt giáo viên (TeacherPenaltyListing port) ─────────────────────────

describe('PenaltyTab — Tiền phạt giáo viên', () => {
  it('đủ cột doltech + counter bài/skill/note + discount + sau discount', () => {
    render(
      <ThemeProvider>
        <MemoryRouter>
          <PenaltyTab />
        </MemoryRouter>
      </ThemeProvider>,
    );

    for (const header of [
      'Teacher',
      'assn chưa duyệt trễ hơn 5 ngày',
      'assn đã duyệt trễ hơn 5 ngày',
      'final chưa chấm trễ hơn 3 ngày',
      'final đã chấm trễ hơn 3 ngày',
      'note chưa điền trễ',
      'note đã điền trễ',
      'tổng tiền phạt',
      'discount',
      'tiền phạt sau discount',
    ]) {
      expect(screen.getByText(header)).toBeInTheDocument();
    }
    // row tu-001: 4 assn chưa duyệt (suffix 'bài' trong meta) + tổng 1.750.000
    const row = screen.getByText('GV Hoàng Nam').closest('tr');
    expect(row?.textContent).toContain('4');
    expect(row?.textContent).toContain('1.750.000');
    expect(row?.textContent).toContain('-300.000'); // discount applied
    expect(row?.textContent).toContain('1.450.000'); // sau discount
    // row tu-002 không discount → '-'
    const row2 = screen.getByText('GV Minh Trang').closest('tr');
    expect(row2?.textContent).toContain('650.000');
  });

  it('row action View → Drawer chi tiết phạt', async () => {
    const user = userEvent.setup();
    render(
      <ThemeProvider>
        <MemoryRouter>
          <PenaltyTab />
        </MemoryRouter>
      </ThemeProvider>,
    );

    await user.click(screen.getByRole('button', { name: 'View phạt GV Minh Trang' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Tiền phạt — GV Minh Trang')).toBeInTheDocument();
    expect(within(dialog).getAllByText(/skill · 400.000/).length).toBeGreaterThanOrEqual(1);
  });
});

// ─── Đánh giá khóa học (CourseReviewListing port) ─────────────────────────────

describe('CourseReviewTab — Đánh giá khóa học', () => {
  it('đủ cột doltech + RANK_DISPLAY_TEXT + AM_REVIEW_TEXT + status đánh giá', () => {
    render(
      <ThemeProvider>
        <MemoryRouter>
          <CourseReviewTab />
        </MemoryRouter>
      </ThemeProvider>,
    );

    for (const header of [
      'Course',
      'teacher',
      'Status',
      'Hạng mức',
      'AD/AM duyệt',
      'Extra bonus',
      'Ghi chú',
      'Bonus',
    ]) {
      expect(screen.getByText(header)).toBeInTheDocument();
    }
    expect(screen.getByText('IELTS 6.0 Sơ Cấp — T3&T5 19:00')).toBeInTheDocument();
    // RANK_DISPLAY_TEXT nguyên bản constants.ts
    expect(screen.getByText('Very good → 250k/skill')).toBeInTheDocument();
    expect(screen.getAllByText('Good → 0k').length).toBe(2);
    expect(screen.getByText('Linear good → 500k/skill')).toBeInTheDocument();
    // AM_REVIEW_TEXT — cr-101 + cr-104 đều 100%
    expect(screen.getAllByText('100%').length).toBe(2);
    // status review — cr-101 + cr-104 COMPLETED → 'Đã đánh giá' x2
    expect(screen.getAllByText('Đã đánh giá').length).toBe(2);
    expect(screen.getByText('Đang đánh giá')).toBeInTheDocument();
    expect(screen.getByText('Chưa đánh giá')).toBeInTheDocument();
    // ghi chú trống → '-'
    expect(screen.getAllByText('-').length).toBeGreaterThanOrEqual(1);
  });

  it('row action View → Drawer chi tiết đánh giá khóa học', async () => {
    const user = userEvent.setup();
    render(
      <ThemeProvider>
        <MemoryRouter>
          <CourseReviewTab />
        </MemoryRouter>
      </ThemeProvider>,
    );

    await user.click(
      screen.getByRole('button', { name: 'View đánh giá IELTS 6.0 Sơ Cấp — T3&T5 19:00' }),
    );
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Đánh giá khóa học — IELTS 6.0 Sơ Cấp — T3&T5 19:00')).toBeInTheDocument();
    // note full text (cell Descriptions render nguyên câu)
    expect(
      within(dialog).getByText('Điểm danh đúng hạn, note HV đầy đủ — duyệt full bonus.'),
    ).toBeInTheDocument();
  });
});
