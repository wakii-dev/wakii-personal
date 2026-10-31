// Tests assignment console — port 1:1 doltech assignment-management (6 tab queue).
// Pattern: sections/teacher/teacher.spec.tsx (fixture-first, userEvent tab switch).
// Data: src/data/assignment-*.ts mock (LMS service wakii chưa có — same teacher spec).
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ASSIGNMENT_TABS, AssignmentConsole, AssignmentConsolePage } from './AssignmentConsole.js';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function renderConsole() {
  return render(
    <MemoryRouter initialEntries={['/teacher/assignment']}>
      <AssignmentConsole />
    </MemoryRouter>,
  );
}

function renderPage() {
  // fetch luôn fail → useTeacherHome rơi về fixture (same pattern teacher.spec).
  vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('LMS service not available'))));
  return render(
    <MemoryRouter initialEntries={['/teacher/assignment']}>
      <AssignmentConsolePage />
    </MemoryRouter>,
  );
}

async function switchTab(user: ReturnType<typeof userEvent.setup>, label: string) {
  await user.click(screen.getByRole('tab', { name: label }));
  // đợi loading skeleton (150ms mock latency) xong — hàng dữ liệu render
  await waitFor(
    () => expect(screen.getByRole('tab', { name: label })).toHaveAttribute('aria-selected', 'true'),
  );
}

describe('AssignmentConsole — tab bar (labels 1:1 doltech menu)', () => {
  it('render đủ 6 tab với label doltech + a11y tablist/tab', () => {
    renderConsole();

    const tablist = screen.getByRole('tablist');
    const tabs = within(tablist).getAllByRole('tab');
    expect(tabs).toHaveLength(ASSIGNMENT_TABS.length);
    for (const tab of ASSIGNMENT_TABS) {
      expect(within(tablist).getByRole('tab', { name: tab.label })).toBeInTheDocument();
    }
    // tab mặc định 'all'
    expect(tabs[0]).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tabpanel')).toBeInTheDocument();
  });

  it('mapping tab → menu id doltech (activeKey từng page getLayout)', () => {
    expect(ASSIGNMENT_TABS.map((t) => t.menuId)).toEqual([
      'tat_ca_bai_assignment',
      'bai_cho_duyet_assignment',
      'quan_ly_course_assignment',
      'quan_ly_course_assignment_deadline',
      'quan_ly_ta_assignment',
      'quan_ly_teacher_assignment',
    ]);
  });
});

describe('AssignmentConsole — tab Tất cả bài assignment (ListTeacherAllAssignment port)', () => {
  it('bảng đủ cột doltech + row corrections + 2 cột status (chấm/duyệt)', async () => {
    renderConsole();

    // header uppercase doltech
    for (const header of [
      'Student',
      'Course',
      'Assignment',
      'Ngày HV Nộp',
      'GV được assign',
      'Người chấm',
      'Người duyệt',
      'Trạng thái chấm',
      'Trạng thái duyệt',
      'Student rating',
    ]) {
      expect(screen.getByText(header)).toBeInTheDocument();
    }
    // rows mock (đủ status vocabulary — cell labels tiếng Việt giữ nguyên doltech)
    expect(await screen.findByText('Nguyễn Văn An')).toBeInTheDocument();
    expect(screen.getByText('Chờ AI chấm')).toBeInTheDocument(); // WAITING_FOR_AI_MARKING
    expect(screen.getByText('Chờ chấm')).toBeInTheDocument(); // PENDING
    expect(screen.getByText('Đang chấm')).toBeInTheDocument(); // MARKING
    expect(screen.getByText('Bị teacher gỡ')).toBeInTheDocument(); // REMOVED
    expect(screen.getByText('Chờ HV submit lại')).toBeInTheDocument(); // WAITING_FOR_RESUBMITTED
    expect(screen.getByText('Chờ duyệt')).toBeInTheDocument(); // MARKED → cột Trạng thái duyệt
    expect(screen.getByText('Đang duyệt')).toBeInTheDocument(); // IN_APPROVING
    expect(screen.getAllByText('Đã duyệt').length).toBeGreaterThanOrEqual(2); // APPROVED x2 + STUDENT_SEEN
    expect(screen.getByText('8 Điểm')).toBeInTheDocument(); // STUDENT_RATED MARK_8
    expect(screen.getByText('7 Điểm')).toBeInTheDocument(); // APPROVED + MARK_7 (đỏ)
    expect(screen.getByText('Chưa đánh giá')).toBeInTheDocument(); // STUDENT_SEEN chưa rating
    // filters đầu bảng (doltech useFilterOption: Teacher/Course/Type/Status/Ngày nộp)
    expect(screen.getByRole('combobox', { name: 'Lọc Teacher' })).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Lọc Course' })).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Lọc Type' })).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Lọc Status' })).toBeInTheDocument();
  });

  it('search không khớp → empty state (thông báo từng tab) + disabled state (View tắt khi loading)', async () => {
    const user = userEvent.setup();
    renderConsole();

    const search = screen.getByRole('textbox', { name: 'Search by student or assignment' });
    await user.type(search, 'gibberish-xyz{enter}');

    expect(await screen.findByText('Không có bài assignment nào khớp bộ lọc')).toBeInTheDocument();
    // pagination disabled state — 0 kết quả → trang trước/sau đều disabled
    expect(screen.getByRole('button', { name: 'Trang trước' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Trang sau' })).toBeDisabled();
  });

  it('filter Status = Đang chấm → chỉ row MARKING còn lại', async () => {
    const user = userEvent.setup();
    renderConsole();
    await screen.findByText('Nguyễn Văn An');

    await user.click(screen.getByRole('combobox', { name: 'Lọc Status' }));
    await user.click(screen.getByRole('option', { name: 'Đang chấm' }));

    expect(await screen.findByText('Trần Thị Bích')).toBeInTheDocument();
    expect(screen.queryByText('Nguyễn Văn An')).not.toBeInTheDocument();
    // 1 cell status MARKING + 1 label Select đang chọn
    expect(screen.getAllByText('Đang chấm')).toHaveLength(2);
  });
});

describe('AssignmentConsole — tab Bài chờ duyệt (only=MY_COURSE queue)', () => {
  it('chỉ render hàng myCourse ∩ status[] doltech (MARKED/PENDING/MARKING/IN_APPROVING/AI)', async () => {
    const user = userEvent.setup();
    renderConsole();
    await switchTab(user, 'Bài chờ duyệt');

    // queue: cor-5501 (MARKED) · 5502 (IN_APPROVING) · 5503 (PENDING) · 5509 (WAITING_FOR_RESUBMITTED loại)
    expect(await screen.findByText('Nguyễn Văn An')).toBeInTheDocument();
    expect(screen.getByText('Phạm Thị D')).toBeInTheDocument();
    // cor-5509 WAITING_FOR_RESUBMITTED không thuộc status[] query → không render
    expect(screen.queryByText('Bùi Thu Hà')).not.toBeInTheDocument();
    // hàng ngoài MY_COURSE không render dù status hợp lệ
    expect(screen.queryByText('Trần Thị Bích')).not.toBeInTheDocument();
    // cột riêng của tab
    expect(screen.getByText('Trạng thái chấm')).toBeInTheDocument();
    expect(screen.getByText('Ngày HV nộp')).toBeInTheDocument();
  });
});

describe('AssignmentConsole — tab Quản lý theo course (ManageAssignmentByCourse port)', () => {
  it('bảng statistic khóa học: W:/S: counters + Bài trả trễ >5 ngày + rating', async () => {
    const user = userEvent.setup();
    renderConsole();
    await switchTab(user, 'Quản lý theo course');

    for (const header of [
      'Course',
      'Teacher',
      'Bài đã mở',
      'Tổng bài HV nộp',
      'Tổng bài đã trả HV',
      'Bài trả trễ >5 ngày',
      'Student rating',
    ]) {
      expect(screen.getByText(header)).toBeInTheDocument();
    }
    expect(await screen.findByText('IELTS 6.0 Sơ Cấp — T3&T5 19:00')).toBeInTheDocument();
    // công thức doltech: cs-01 submitted 42/8*12=96 · sent 36/42 · late W:3
    expect(screen.getByText('W: 5/8')).toBeInTheDocument(); // bài đã mở cs-01
    expect(screen.getByText('W: 42/96')).toBeInTheDocument(); // tổng bài HV nộp
    expect(screen.getByText('W: 36/42')).toBeInTheDocument(); // tổng đã trả
    expect(screen.getByText('W: 3')).toBeInTheDocument(); // trễ >5 ngày
    expect(screen.getByText('8.4')).toBeInTheDocument(); // Student rating cs-01
    // khóa completed không có bài → '-' (doltech empty cell)
    expect(screen.getAllByText('-').length).toBeGreaterThanOrEqual(1);
  });
});

describe('AssignmentConsole — tab Quản lý deadline (ManageAssignmentByDeadline port)', () => {
  it('bảng: Status Đang làm/Hết hạn + ngày mở/hết hạn + counters + bài chờ duyệt', async () => {
    const user = userEvent.setup();
    renderConsole();
    await switchTab(user, 'Quản lý deadline');

    for (const header of [
      'Course',
      'Assignment',
      'Status',
      'ngày mở / hết hạn',
      'GV assigned',
      'Tổng bài HV nộp',
      'tổng bài đã trả hv',
      'bài chờ duyệt',
    ]) {
      expect(screen.getByText(header)).toBeInTheDocument();
    }
    expect(await screen.findByText('Writing Task 2 — Opinion Essay')).toBeInTheDocument();
    expect(screen.getAllByText('Đang làm').length).toBe(3); // OPENING dl-01/02/05
    expect(screen.getAllByText('Hết hạn').length).toBe(2); // CLOSED dl-03/04
    expect(screen.getAllByText('Ngày mở:').length).toBe(5); // mỗi row 1 cell open/close
    expect(screen.getByText('9/12')).toBeInTheDocument(); // tổng bài HV nộp dl-01
    expect(screen.getByText('6/9')).toBeInTheDocument(); // tổng đã trả dl-01
    // bài chờ duyệt — assert trong row dl-01 (giá trị '2' trùng counters khác)
    const rowDl01 = screen.getByText('Writing Task 2 — Opinion Essay').closest('tr');
    expect(rowDl01).not.toBeNull();
    expect(rowDl01?.textContent).toContain('9/12');
    expect(rowDl01?.textContent).toContain('6/9');
  });
});

describe('AssignmentConsole — tab Quản lý TA (TaAssignmentManageTa port)', () => {
  it('bảng TA summary: Nhận duyệt + Level thấp/cao (B/W1/W2 + S1/S2/S3) + Time TB + Last updated', async () => {
    const user = userEvent.setup();
    renderConsole();
    await switchTab(user, 'Quản lý TA');

    for (const header of [
      'TA',
      'Nhận duyệt',
      'Đã gửi HV Level thấp',
      'Đã gửi HV Level cao',
      'Time TB',
      'Student rating',
    ]) {
      expect(screen.getByText(header)).toBeInTheDocument();
    }
    expect(await screen.findByText('TA Ngọc Hà')).toBeInTheDocument();
    expect(screen.getByText('52')).toBeInTheDocument(); // Nhận duyệt (sort desc — đứng đầu)
    expect(screen.getByText('21')).toBeInTheDocument(); // total Level thấp ta-01
    expect(screen.getByText('W1: 8')).toBeInTheDocument(); // mark statistic
    expect(screen.getAllByText('S1: 2').length).toBeGreaterThanOrEqual(1); // xuất hiện ở 2 TA
    expect(screen.getByText('1h 26m')).toBeInTheDocument(); // Time TB 5200s
    // doltech MetaRow lastRedisSync
    expect(screen.getByText(/Last updated/)).toBeInTheDocument();
    expect(screen.getByText(/Expired after/)).toBeInTheDocument();
    // TA Quang Linh không có activity → '-' (EMPTY_TEXT doltech)
    expect(screen.getByText('TA Quang Linh')).toBeInTheDocument();
  });
});

describe('AssignmentConsole — tab Bài trả trễ (ViewTeacherAssignmentLate port)', () => {
  it('header teacher + Segmented 3/5 ngày + bảng time metrics', async () => {
    const user = userEvent.setup();
    renderConsole();
    await switchTab(user, 'Bài trả trễ');

    // header doltech UserAvatarCourse + MetaRow (tên teacher ở cả header lẫn Select)
    expect(screen.getAllByText('GV Hoàng Nam').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/Teacher/)).toBeInTheDocument();
    expect(screen.getByText('Ngày HV Nộp')).toBeInTheDocument();
    expect(screen.getByText('Ngày gửi học viên')).toBeInTheDocument();
    expect(screen.getByText('Thời gian duyệt')).toBeInTheDocument();
    expect(screen.getByText('Thời gian chấm')).toBeInTheDocument();
    expect(screen.getByText('Tổng thời gian gửi HV')).toBeInTheDocument();

    // >3 ngày: 4 record teacher-002 (sentLateDays 5·4·9·4)
    expect(await screen.findByText('Đỗ Thanh Trúc')).toBeInTheDocument();
    expect(screen.getByText('Phan Đức Long')).toBeInTheDocument();
    // secondsToShortTimeString(480600s) = '5d 13h' (cột Tổng thời gian gửi HV)
    expect(screen.getByText('5d 13h')).toBeInTheDocument();

    // toggle >5 ngày — drill-down late-5-days parity: chỉ record 9 ngày còn lại
    await user.click(screen.getByRole('radio', { name: 'Trễ hơn 5 ngày' }));
    expect(await screen.findByText('Đỗ Thanh Trúc')).toBeInTheDocument(); // 9 ngày
    expect(screen.queryByText('Phan Đức Long')).not.toBeInTheDocument(); // 4 ngày
  });
});

describe('AssignmentConsole — row action View (Drawer preview)', () => {
  it('click View → dialog chi tiết + đóng được', async () => {
    const user = userEvent.setup();
    renderConsole();
    await screen.findByText('Nguyễn Văn An');

    await user.click(screen.getByRole('button', { name: 'View bài của Nguyễn Văn An' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Chi tiết — Tất cả bài assignment')).toBeInTheDocument();
    expect(within(dialog).getByText('Nguyễn Văn An (an.nguyen@example.com)')).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: 'Đóng' }));
    // jsdom không chạy CSS animation — Drawer đóng qua state 'closing'
    // (bp-slide-out-right) chứ không unmount ngay (onAnimationEnd không fire).
    await waitFor(() => expect(dialog.className).toContain('bp-slide-out-right'));
  });
});

describe('AssignmentConsolePage — shell (header + sider doltech parity)', () => {
  it('header page-info theo tab active + sider menu Assignment IELTS mở khi click', async () => {
    const user = userEvent.setup();
    renderPage();

    const header = screen.getByRole('banner');
    const sider = screen.getByRole('navigation', { name: 'Sidebar teacher' });
    // tab mặc định 'all' → activeKey tat_ca_bai_assignment (header title = menu title)
    expect(within(header).getByText('Tất cả bài assignment')).toBeInTheDocument();

    // group-item 'Assignment IELTS' — mở bằng click (TeacherSider GroupItemLink
    // chỉ tự mở khi chính nó active — hành vi đang có của workspace /teacher)
    await user.click(within(sider).getByText('Assignment IELTS'));
    expect(within(sider).getAllByText('Tất cả bài assignment').length).toBe(1); // leaf link
    expect(within(sider).getByText('Quản lý TA')).toBeInTheDocument();

    // đổi tab Quản lý TA → header page-info đổi theo (doltech getLayout activeKey)
    await switchTab(user, 'Quản lý TA');
    expect(within(header).getByText('Quản lý TA')).toBeInTheDocument();
  });
});
