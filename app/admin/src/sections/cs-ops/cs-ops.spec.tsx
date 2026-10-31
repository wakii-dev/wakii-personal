// Tests cs-ops console — port 1:1 doltech ECCS admin (8 tab Daily Task + entrance
// dashboard). Pattern: sections/assignment/assignment.spec.tsx (fixture-first,
// userEvent tab switch + filter + row action). Data: src/data/cs-ops-*.ts mock
// (LMS service wakii chưa có — same assignment spec).
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CS_OPS_TABS, CsOpsConsole, CsOpsConsolePage } from './CsOpsConsole.js';
import { goiVangStatusOf } from './GoiVangTab.js';
import { GOI_VANG_RECORDS } from '../../data/cs-ops-daily-task.js';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function renderConsole() {
  return render(
    <MemoryRouter initialEntries={['/cs-ops']}>
      <CsOpsConsole />
    </MemoryRouter>,
  );
}

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/cs-ops']}>
      <CsOpsConsolePage />
    </MemoryRouter>,
  );
}

async function switchTab(user: ReturnType<typeof userEvent.setup>, label: string) {
  await user.click(screen.getByRole('tab', { name: label }));
  await waitFor(() =>
    expect(screen.getByRole('tab', { name: label })).toHaveAttribute('aria-selected', 'true'),
  );
}

describe('CsOpsConsole — tab bar (labels 1:1 doltech menu)', () => {
  it('render đủ 9 tab với label doltech + a11y tablist/tab', () => {
    renderConsole();

    const tablist = screen.getByRole('tablist');
    const tabs = within(tablist).getAllByRole('tab');
    expect(tabs).toHaveLength(CS_OPS_TABS.length);
    for (const tab of CS_OPS_TABS) {
      expect(within(tablist).getByRole('tab', { name: tab.label })).toBeInTheDocument();
    }
    // tab mặc định 'attendance-gv'
    expect(tabs[0]).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tabpanel')).toBeInTheDocument();
  });

  it('mapping tab → menu id doltech (activeKey từng page getLayout)', () => {
    expect(CS_OPS_TABS.map((t) => t.menuId)).toEqual([
      'daily_task_attendance_gv',
      'daily_task_attendance_hv',
      'daily_task_danh_sach_goi_vang',
      'daily_task_danh_sach_red_flag',
      'daily_task_cheating_red_flag',
      'feedback_form',
      'entrance_form',
      'request_xep_hoc_bu',
      'khoa_hoc_entrance_test_dashboard',
    ]);
  });
});

describe('CsOpsConsole — tab Attendance GV (SectionBuoiCanDiemDanh port)', () => {
  it('bảng đủ cột doltech + status vocabulary điểm danh + filters', async () => {
    renderConsole();

    for (const header of ['NGÀY/BUỔI', 'COURSE/SYLLABUS CODE', 'GV', 'STATUS', 'CS PHỤ TRÁCH']) {
      expect(screen.getByText(header)).toBeInTheDocument();
    }
    // section title + extraInfo 'N buổi'
    expect(screen.getByText('Buổi cần điểm danh')).toBeInTheDocument();
    expect(screen.getByText('5 buổi')).toBeInTheDocument();
    // rows mock — đủ status vocabulary (CellCourseAttendance labels tiếng Việt)
    expect(await screen.findByText('Trễ điểm danh')).toBeInTheDocument(); // LATE
    expect(screen.getByText('Chưa điểm danh')).toBeInTheDocument(); // NOT_COMPLETED
    expect(screen.getByText('Đã điểm danh trễ')).toBeInTheDocument(); // LATE_BUT_COMPLETED
    expect(screen.getByText('Đã điểm danh')).toBeInTheDocument(); // COMPLETED
    expect(screen.getByText('Chưa diễn ra')).toBeInTheDocument(); // UPCOMING
    // 'Đã qua Xh' — secondsToShortTimeString(259200s) = '3d'
    expect(screen.getByText(/Đã qua 3d/)).toBeInTheDocument();
    // GV cell — supplyTeacher ưu tiên với label 'Dạy thay' (sch-1102)
    expect(screen.getByText('Dạy thay')).toBeInTheDocument();
    // filters đầu bảng (doltech useCSDiemDanhFilterOptions: Teacher/CS phụ trách/sort)
    expect(screen.getByRole('combobox', { name: 'Lọc Teacher' })).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Lọc CS phụ trách' })).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Sắp xếp ngày/buổi' })).toBeInTheDocument();
  });

  it('search buổi ID không khớp → empty state', async () => {
    const user = userEvent.setup();
    renderConsole();

    const search = screen.getByRole('textbox', { name: 'Search by buổi ID' });
    await user.type(search, 'gibberish-xyz{enter}');

    expect(await screen.findByText('Không có buổi cần điểm danh nào khớp bộ lọc')).toBeInTheDocument();
  });

  it('filter Teacher = GV Minh Tuấn → chỉ buổi của GV đó còn lại', async () => {
    const user = userEvent.setup();
    renderConsole();
    await screen.findByText('Trễ điểm danh');

    await user.click(screen.getByRole('combobox', { name: 'Lọc Teacher' }));
    await user.click(screen.getByRole('option', { name: 'GV Minh Tuấn' }));

    expect(await screen.findByText('L-PART3-SHORT-TALK')).toBeInTheDocument(); // sch-0811
    expect(screen.queryByText('W2-OPINION-ESSAY')).not.toBeInTheDocument();
    expect(screen.getByText('1 buổi')).toBeInTheDocument();
  });

  it('row action View → Drawer chi tiết + đóng được', async () => {
    const user = userEvent.setup();
    renderConsole();
    await screen.findByText('Trễ điểm danh');

    await user.click(screen.getByRole('button', { name: 'View buổi 8 — IELTS 6.0 Sơ Cấp — T3&T5 19:00' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Chi tiết — Attendance GV')).toBeInTheDocument();
    expect(within(dialog).getByText('CS Lan Phương')).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: 'Đóng' }));
    await waitFor(() => expect(dialog.className).toContain('bp-slide-out-right'));
  });
});

describe('CsOpsConsole — tab Attendance HV (SectionDiemDanhTheoBuoi port)', () => {
  it('bảng đủ cột: SYLLABUS/COURSE + HỌC BÙ/HV VẮNG/RED FLAG + row cancel mờ', async () => {
    const user = userEvent.setup();
    renderConsole();
    await switchTab(user, 'Attendance HV');

    for (const header of [
      'NGÀY/BUỔI',
      'SYLLABUS',
      'COURSE',
      'GV',
      'Status',
      'HỌC BÙ',
      'HV VẮNG',
      'RED FLAG',
      'CS PHỤ TRÁCH',
    ]) {
      expect(screen.getByText(header)).toBeInTheDocument();
    }
    // counters mock — CellNumber 'N HV' + CellNumberByNumber 'a/b' (đợi row render xong 150ms latency)
    expect(await screen.findByText('2 HV')).toBeInTheDocument(); // sch-1024 học bù
    expect(screen.getByText('3/12')).toBeInTheDocument(); // sch-1024 HV vắng
    expect(screen.getByText('1/12')).toBeInTheDocument(); // sch-1024 red flag
    // buổi cancel (syllabusCode 'cancel') vẫn render nhưng cell mờ
    expect(screen.getByText('Buổi nghỉ lễ — tổng hợp lớp')).toBeInTheDocument();
    // filter Status
    expect(screen.getByRole('combobox', { name: 'Lọc Status' })).toBeInTheDocument();
  });

  it('filter Status = Chưa điểm danh → chỉ buổi chưa check', async () => {
    const user = userEvent.setup();
    renderConsole();
    await switchTab(user, 'Attendance HV');

    await user.click(screen.getByRole('combobox', { name: 'Lọc Status' }));
    await user.click(screen.getByRole('option', { name: 'Chưa điểm danh' }));

    expect(await screen.findByText('L-PART3-SHORT-TALK')).toBeInTheDocument(); // sch-0811
    expect(screen.queryByText('W2-OPINION-ESSAY')).not.toBeInTheDocument(); // sch-1024 đã check
  });
});

describe('CsOpsConsole — tab Danh sách gọi vắng (SectionHVVangCanLienHe port)', () => {
  it('bảng đủ cột + status vocabulary (Chưa làm/Đang làm/Đã làm/Archived)', async () => {
    const user = userEvent.setup();
    renderConsole();
    await switchTab(user, 'Danh sách gọi vắng');
    await screen.findByText('Nguyễn Văn An'); // đợi 150ms mock latency

    for (const header of [
      'Học viên',
      'Hubspot id',
      'Ngày vắng',
      'Đã vắng',
      'GV',
      'cs owner',
      'Status',
      'Deadline',
      'Last activity',
      'sms/email',
    ]) {
      expect(screen.getByText(header)).toBeInTheDocument();
    }
    // status cell (CellStatus + CellGoiVangDeadline port) — 2 row chưa gọi (9001 + 9005)
    expect(screen.getAllByText('Chưa làm')).toHaveLength(2);
    expect(screen.getByText('Đã làm')).toBeInTheDocument(); // gvv-9002 (actionAt)
    expect(screen.getByText('Đang làm')).toBeInTheDocument(); // gvv-9003 (note, chưa action)
    expect(screen.getByText('Archived')).toBeInTheDocument(); // gvv-9004
    expect(screen.getByText(/Done:/)).toBeInTheDocument();
    expect(screen.getAllByText(/From:/).length).toBe(3); // 9001 + 9003 + 9005 (deadline chưa action)
    expect(screen.getByText('2 buổi')).toBeInTheDocument(); // Đã vắng gvv-9001
  });

  it('goiVangStatusOf — derive callStatus từ csAbsentNote (filter Status mapping)', () => {
    const [chuaGoii, daLienHe, khongGap, archived] = GOI_VANG_RECORDS;
    expect(goiVangStatusOf(chuaGoii)).toBe('');
    expect(goiVangStatusOf(daLienHe)).toBe('CALL_SUCCESS');
    expect(goiVangStatusOf(khongGap)).toBe('CALL_FAILED');
    expect(goiVangStatusOf(archived)).toBe('ARCHIVED');
  });

  it('filter Status = Đã liên hệ thành công → chỉ row CALL_SUCCESS', async () => {
    const user = userEvent.setup();
    renderConsole();
    await switchTab(user, 'Danh sách gọi vắng');
    await screen.findByText('Trần Thị Bích');

    await user.click(screen.getByRole('combobox', { name: 'Lọc Status' }));
    await user.click(screen.getByRole('option', { name: 'Đã liên hệ thành công' }));

    expect(await screen.findByText('Trần Thị Bích')).toBeInTheDocument(); // gvv-9002
    expect(screen.queryByText('Nguyễn Văn An')).not.toBeInTheDocument(); // chưa gọi
    // '1 buổi' — vừa là cell Đã vắng vừa là section count (lọc còn 1 row)
    expect(screen.getAllByText('1 buổi').length).toBe(2);
  });

  it('row action Ghi note → modal form + Lưu note chuyển row sang Đã làm', async () => {
    const user = userEvent.setup();
    renderConsole();
    await switchTab(user, 'Danh sách gọi vắng');
    await screen.findByText('Nguyễn Văn An');

    await user.click(screen.getByRole('button', { name: 'Ghi note buổi gọi vắng Nguyễn Văn An' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/Ghi note buổi gọi vắng — Nguyễn Văn An/)).toBeInTheDocument();

    const textarea = within(dialog).getByRole('textbox', { name: 'Nội dung note CS' });
    await user.type(textarea, 'Đã gọi — HV xin học bù cuối tuần.');
    await user.click(within(dialog).getByRole('button', { name: 'Lưu note' }));

    // note lưu → row Nguyễn Văn An chuyển 'Đã làm' (actionAt set)
    expect(await screen.findByText('Nguyễn Văn An')).toBeInTheDocument();
    const row = screen.getByText('Nguyễn Văn An').closest('tr');
    expect(row?.textContent).toContain('Đã làm');
  });
});

describe('CsOpsConsole — tab Danh sách Red Flag (SectionAllRedFlag port)', () => {
  it('bảng đủ cột + status vocabulary + default lọc Chưa làm', async () => {
    const user = userEvent.setup();
    renderConsole();
    await switchTab(user, 'Danh sách Red Flag');

    for (const header of [
      'HỌC VIÊN',
      'Hubspot id',
      'COURSE',
      'NOTE RED FLAG',
      'TOTAL RED flag',
      'NGÀY TẠO',
      'STATUS',
      'result',
      'Deadline',
      'cs owner',
      'Last activity',
    ]) {
      expect(screen.getByText(header)).toBeInTheDocument();
    }
    // default status 'CHUA_LAM' (parity section RED FLAG CHƯA LÀM) → chỉ rf-3001
    expect(await screen.findByText('Trần Thị Bích')).toBeInTheDocument();
    expect(screen.queryByText('Đỗ Thanh Trúc')).not.toBeInTheDocument();
    expect(screen.getByText('Không hoàn thành bài tập trên lớp 2 buổi liên tiếp')).toBeInTheDocument();
    expect(screen.getByText('3')).toBeInTheDocument(); // TOTAL RED flag
  });

  it('filter Status = Đang làm → red flag đang xử lý; cheating flag không lọt tab Trong khoá', async () => {
    const user = userEvent.setup();
    renderConsole();
    await switchTab(user, 'Danh sách Red Flag');

    await user.click(screen.getByRole('combobox', { name: 'Lọc Status' }));
    await user.click(screen.getByRole('option', { name: 'Đang làm' }));

    expect(await screen.findByText('Đỗ Thanh Trúc')).toBeInTheDocument(); // rf-3002
    // rf-3004 Lê Văn C là cheating → chỉ ở tab Mark cheating (parity route riêng)
    expect(screen.queryByText('Lê Văn C')).not.toBeInTheDocument();
    expect(screen.queryByText('Trần Thị Bích')).not.toBeInTheDocument();
  });

  it('tab Mark cheating — chỉ red flag cheating (route mark-cheating port)', async () => {
    const user = userEvent.setup();
    renderConsole();
    await switchTab(user, 'Mark cheating');

    expect(await screen.findByText('Lê Văn C')).toBeInTheDocument(); // rf-3004 cheating
    expect(screen.queryByText('Trần Thị Bích')).not.toBeInTheDocument(); // non-cheating
    expect(screen.getByText('Thi hộ Speaking online — evidence recording')).toBeInTheDocument();
  });
});

describe('CsOpsConsole — tab Feedback form (SectionMissingFeedbackForm port)', () => {
  it('bảng đủ cột + system nhắc màu theo count + filter Trạng thái nhắc', async () => {
    const user = userEvent.setup();
    renderConsole();
    await switchTab(user, 'Feedback form');

    for (const header of [
      'Học viên',
      'Hubspot id',
      'COURSE',
      'giáo viên',
      'system nhắc',
      'CS PHỤ TRÁCH',
      'Note',
    ]) {
      expect(screen.getByText(header)).toBeInTheDocument();
    }
    expect(await screen.findByText('Nguyễn Văn An')).toBeInTheDocument();
    expect(screen.getByText('Gửi mail lần 1')).toBeInTheDocument();
    expect(screen.getByText('Gửi mail lần 2')).toBeInTheDocument();
    expect(screen.getByText('Gửi mail lần 3')).toBeInTheDocument();
    // filter 'Trạng thái nhắc' — Chưa nhắc → empty
    await user.click(screen.getByRole('combobox', { name: 'Lọc Trạng thái nhắc' }));
    await user.click(screen.getByRole('option', { name: 'Chưa nhắc' }));
    expect(await screen.findByText('Không có HV thiếu feedback form nào khớp bộ lọc')).toBeInTheDocument();
  });
});

describe('CsOpsConsole — tab Entrance form (SectionMissingEntranceForm port)', () => {
  it('bảng đủ cột (không COURSE) + 2 HV mock', async () => {
    const user = userEvent.setup();
    renderConsole();
    await switchTab(user, 'Entrance form');

    expect(screen.getByText('Học viên')).toBeInTheDocument();
    expect(screen.getByText('system nhắc')).toBeInTheDocument();
    expect(screen.queryByText('COURSE')).not.toBeInTheDocument();
    expect(await screen.findByText('Vũ Ngọc Mai')).toBeInTheDocument();
    expect(screen.getByText('Phan Đức Long')).toBeInTheDocument();
    // note có sẵn — CellNoteIcon có note → aria-label 'Có note CS'
    expect(screen.getAllByRole('img', { name: 'Có note CS' }).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByRole('img', { name: 'Chưa có note' }).length).toBeGreaterThanOrEqual(1);
  });
});

describe('CsOpsConsole — tab Xếp bù sau vắng (SectionHVCanXepHocBu port)', () => {
  it("bảng đủ cột + BUỔI BÙ '-' khi chưa xếp + filter Status", async () => {
    const user = userEvent.setup();
    renderConsole();
    await switchTab(user, 'Xếp bù sau vắng');

    for (const header of [
      'HỌC VIÊN',
      'BUỔI VẮNG',
      'BUỔI BÙ',
      'COURSE/SYLLABUS CODE',
      'CS PHỤ TRÁCH',
      'CS THỰC HIỆN',
      'LAST MODIFIED',
      'ACTION',
    ]) {
      expect(screen.getByText(header)).toBeInTheDocument();
    }
    expect(await screen.findByText('Nguyễn Văn An')).toBeInTheDocument();
    expect(screen.getAllByText('Chưa xếp')).toHaveLength(2); // xb-2003 + xb-2004 chưa có buổi bù
    expect(screen.getAllByText('Xếp bù')).toHaveLength(2); // row action cho 2 row chưa xếp
    expect(screen.getAllByText('Xem buổi bù')).toHaveLength(2); // row action đã xếp (xb-2001/2002)
  });

  it('row action Xếp bù → modal xác nhận → BUỔI BÙ được điền', async () => {
    const user = userEvent.setup();
    renderConsole();
    await switchTab(user, 'Xếp bù sau vắng');
    await screen.findByText('Đỗ Thanh Trúc');

    await user.click(screen.getByRole('button', { name: 'Xếp học bù cho Đỗ Thanh Trúc' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/Xếp học bù — Đỗ Thanh Trúc/)).toBeInTheDocument();
    expect(within(dialog).getByText(/Buổi bù gợi ý/)).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: 'Xác nhận xếp bù' }));
    expect(screen.getByText('Buổi 6')).toBeInTheDocument(); // oldSessionNumber 5 + 1
    // row Đỗ Thanh Trúc đã có buổi bù — action đổi thành 'Xem buổi bù'
    expect(
      screen.queryByRole('button', { name: 'Xếp học bù cho Đỗ Thanh Trúc' }),
    ).not.toBeInTheDocument();
  });
});

describe('CsOpsConsole — tab Dashboard (OverallSummarizeComponent port)', () => {
  it('stats THỐNG KÊ + trend % + 2 activity box (TM/TA + EC)', async () => {
    const user = userEvent.setup();
    renderConsole();
    await switchTab(user, 'Dashboard');

    expect(screen.getByText('THỐNG KÊ')).toBeInTheDocument();
    for (const title of [
      'Tổng số bài chờ chấm',
      'Tổng số bài mới nộp hôm qua',
      'Tổng số bài đang chấm',
      'Tổng số bài bị hệ thống gỡ',
      'Thời gian trả bài trung bình',
    ]) {
      expect(screen.getByText(title)).toBeInTheDocument();
    }
    // bigText: secondsToHm(26*3600 + 24*60) = '26h24m'; 26 chờ chấm
    expect(screen.getByText('26')).toBeInTheDocument();
    expect(screen.getByText('26h24m')).toBeInTheDocument();
    // trend: before 31h40 → now 26h24 → round(-16.63) = -17% (giảm → green + arrow down)
    expect(screen.getByText('-17%')).toBeInTheDocument();
    expect(screen.getByText('Last 7 days')).toBeInTheDocument();
    // activity boxes — TM/TA 3 item, EC 2 item
    expect(
      screen.getByRole('region', { name: 'TM/TA có hoạt động trong 3 ngày gần đây' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'EC có hoạt động trong 3 ngày gần đây' })).toBeInTheDocument();
    expect(screen.getByText('TA Ngọc Hà')).toBeInTheDocument();
    expect(screen.getByText('EC Minh Thư')).toBeInTheDocument();
  });
});

describe('CsOpsConsolePage — shell (header + sider ECCS parity)', () => {
  it('header page-info theo tab active + sider menu Daily Task mở khi click', async () => {
    const user = userEvent.setup();
    renderPage();

    const header = screen.getByRole('banner');
    const sider = screen.getByRole('navigation', { name: 'Sidebar teacher' });
    // tab mặc định 'attendance-gv' → header title = menu title
    expect(within(header).getByText('Attendance GV')).toBeInTheDocument();
    // menu tree ECCS port — group 'Daily Task' + group-item 'Vắng/xếp bù/thêm' mở sẵn?
    // TeacherSider GroupItemLink chỉ tự mở khi chính nó active — click để mở
    await user.click(within(sider).getByText('Vắng/xếp bù/thêm'));
    expect(within(sider).getAllByText('Danh sách gọi vắng').length).toBe(1); // leaf link
    expect(within(sider).getByText('Xếp bù sau vắng')).toBeInTheDocument();

    // đổi tab Dashboard → header page-info đổi theo (doltech getLayout activeKey)
    await switchTab(user, 'Dashboard');
    expect(within(header).getByText('Dashboard')).toBeInTheDocument();
  });
});
