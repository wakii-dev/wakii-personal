// Tests final-test marking console — port 1:1 doltech pages/final-test:
//   overview (TaTMFinalTestOverview) · waiting-for-mark · in-marking · marked ·
//   request-re-submit (List*) · teacher-statistic (ListFinalTestEmployeeStatistic).
// Pattern teacher.spec.tsx / Users.test.tsx: MemoryRouter (+ThemeProvider vì
// render Modal/Popover/EmptyState của ui-kit). Data: mock module trực tiếp
// (FINAL_TEST_* — không fetch nên không stub).
// Lưu ý mốc thời gian: mock dates năm 2026 còn máy test chạy ngày thật — KHÔNG
// assert label phụ thuộc đồng hồ ('Hết hạn'/'Đang mở', time-ago).
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import type { ReactElement } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { ThemeProvider } from '../../theme.js';
import { FinalTestWorkspace, resolveActiveKey } from './FinalTestWorkspace.js';
import { InMarking, Marked, RequestReSubmit, WaitingForMark } from './Queues.js';
import { TeacherStatistic } from './TeacherStatistic.js';

function renderAt(path: string) {
  return render(
    <ThemeProvider>
      <MemoryRouter initialEntries={[path]}>
        <FinalTestWorkspace />
      </MemoryRouter>
    </ThemeProvider>,
  );
}

function renderStandalone(ui: ReactElement) {
  return render(
    <ThemeProvider>
      <MemoryRouter>{ui}</MemoryRouter>
    </ThemeProvider>,
  );
}

afterEach(() => {
  cleanup();
});

describe('FinalTestWorkspace — shell (AdminTeacherLayoutStateful port)', () => {
  it('route gốc /teacher/final-test → activeKey tong_quan + header "Tổng quan" + sider Final test IELTS', () => {
    renderAt('/teacher/final-test');

    const workspace = screen.getByTestId('final-test-workspace');
    expect(workspace).toHaveAttribute('data-active-key', 'tong_quan_final_test');

    const header = screen.getByRole('banner');
    // title + description đều 'Tổng quan' (doltech description = 'Tổng quan')
    expect(within(header).getAllByText('Tổng quan')).toHaveLength(2);
    // sider nhóm Final test IELTS mở khi active
    expect(screen.getByText('Final test IELTS')).toBeInTheDocument();
    // badge 'Bài HV chờ chấm' = mock queue count (4 rows) — scope trong sider
    const sider = screen.getByRole('navigation', { name: 'Sidebar teacher' });
    expect(within(sider).getByText('4')).toBeInTheDocument();
  });

  it('derive activeKey từ sub-route doltech (routing config path giữ nguyên)', () => {
    expect(resolveActiveKey('/teacher/final-test/all/waiting-for-mark')).toBe(
      'bai_hv_cho_cham_final_test',
    );
    expect(resolveActiveKey('/teacher/final-test/me/request-re-submit')).toBe(
      'bai_da_tra_lai_lop_cua_toi_final_test',
    );
    expect(resolveActiveKey('/teacher/final-test/me/in-marking')).toBe(
      'bai_dang_cham_lop_cua_toi_final_test',
    );
    expect(resolveActiveKey('/teacher/final-test/me/marked')).toBe(
      'bai_da_cham_lop_cua_toi_final_test',
    );
    expect(resolveActiveKey('/teacher/final-test/all/teacher-statistic')).toBe(
      'quan_ly_teacher_final_test',
    );
    // path lạ → overview (default như doltech land /final-test)
    expect(resolveActiveKey('/teacher/final-test/all/listing')).toBe('tong_quan_final_test');
  });
});

describe('Overview — TATMFinalTestOverview port', () => {
  it('render 3 nhóm stats + trend + multi-metric + 2 bảng activity', async () => {
    renderAt('/teacher/final-test');

    const overview = await screen.findByTestId('ft-overview');
    expect(overview).toBeInTheDocument();

    // section titles (UPPERCASE giữ nguyên doltech)
    expect(screen.getByText('THỐNG KÊ SKILL CHẤM TRỄ')).toBeInTheDocument();
    expect(screen.getByText('TỐC ĐỘ 7 NGÀY GẦN ĐÂY')).toBeInTheDocument();
    expect(screen.getByText('TÌNH HÌNH HIỆN TẠI')).toBeInTheDocument();

    // late stats (BoxStatisticTrend)
    expect(screen.getByText('Trễ hơn 2 ngày')).toBeInTheDocument();
    expect(screen.getByText('Trễ hơn 4 ngày')).toBeInTheDocument();
    expect(screen.getByText('Trễ hơn 7 ngày')).toBeInTheDocument();

    // tốc độ chấm (avg + subtitle 'Last 7 days' + percentage trend)
    expect(screen.getByText('Thời gian nhận chấm trung bình')).toBeInTheDocument();
    expect(screen.getByText('Thời gian chấm trung bình')).toBeInTheDocument();
    expect(screen.getByText('Thời gian tổng trung bình')).toBeInTheDocument();
    expect(screen.getAllByText('Last 7 days')).toHaveLength(3);
    // getChangePercentage(last7, avg): 6h40m→7h12m = +8% · 28h05m→26h48m = -5% ·
    // 31h30m→34h = +8% (box 1 + box 3 cùng +8%)
    expect(screen.getAllByText('+8%')).toHaveLength(2);
    expect(screen.getByText('-5%')).toBeInTheDocument();

    // tình hình hiện tại (BoxStatisticMultiMetric)
    expect(screen.getByText('Tình hình chấm bài normal course')).toBeInTheDocument();
    expect(screen.getByText('Tình hình chấm bài rolling course')).toBeInTheDocument();
    expect(screen.getByText('Bài chờ chấm')).toBeInTheDocument();
    expect(screen.getByText('Số skills đang chấm')).toBeInTheDocument();

    // activity last-3-days (GV + TA/TM)
    expect(
      screen.getByText('GV có hoạt động trong 3 ngày gần đây'),
    ).toBeInTheDocument();
    expect(screen.getByText('Nguyễn Thị Hải')).toBeInTheDocument();
    expect(screen.getByText('Đỗ Thị Mai')).toBeInTheDocument();
  });
});

describe('WaitingForMark — Bài HV chờ chấm', () => {
  it('route waiting-for-mark → bảng đúng cột doltech (take shared 5 + AI chấm xong + GV ĐƯỢC ASSIGN)', async () => {
    renderAt('/teacher/final-test/all/waiting-for-mark');

    const header = screen.getByRole('banner');
    await waitFor(() =>
      expect(within(header).getAllByText('Bài HV chờ chấm')).toHaveLength(2), // title + desc
    );

    const table = await screen.findByRole('table', { name: 'Bài HV chờ chấm' });
    for (const col of [
      'STUDENT',
      'COURSE',
      'THỜI GIAN COURSE',
      'TEST',
      'MODE',
      'AI chấm xong',
      'TIẾN ĐỘ CHẤM BÀI',
      'GV ĐƯỢC ASSIGN',
    ]) {
      expect(within(table).getByText(col)).toBeInTheDocument();
    }
    // cột TEST STATUS / TIẾN ĐỘ LÀM BÀI bị slice bỏ (take 5) như doltech
    expect(within(table).queryByText('TEST STATUS')).not.toBeInTheDocument();

    // dòng đầu fixture
    expect(within(table).getByText('Trần Thị Bích')).toBeInTheDocument();
    expect(within(table).getByText('IELTS Final Test — Full 4 skills')).toBeInTheDocument();
    // GV được assign + skill letters W, S (cell text gộp name + '(W, S)')
    const firstRow = within(table).getByText('Trần Thị Bích').closest('tr');
    expect(firstRow).toHaveTextContent('Nguyễn Thị Hải');
    expect(firstRow).toHaveTextContent('(W, S)');
    // dòng chưa assign → '-'
    expect(within(table).getAllByText('-').length).toBeGreaterThanOrEqual(2);
    // tổng số dòng
    expect(screen.getByText('Tổng 4 bài test')).toBeInTheDocument();
  });

  it('search theo tên/email → lọc local + tổng cập nhật', async () => {
    const user = userEvent.setup();
    renderAt('/teacher/final-test/all/waiting-for-mark');

    // đợi bảng render xong (hết skeleton) trước khi gõ — footer total render
    // cả khi loading nên KHÔNG dùng làm tín hiệu ready.
    await screen.findByRole('table', { name: 'Bài HV chờ chấm' });
    const search = screen.getByRole('searchbox', { name: 'Search by name, email, sdt' });
    await user.type(search, 'bich.tran@example.com');

    expect(await screen.findByText('Tổng 1 bài test')).toBeInTheDocument();
    expect(screen.getByText('Trần Thị Bích')).toBeInTheDocument();
    expect(screen.queryByText('Nguyễn Văn An')).not.toBeInTheDocument();
  });

  it('hành động assign marker: Đổi teacher → modal "Chọn teacher mới" → chọn + Xác nhận → toast + cell cập nhật', async () => {
    const user = userEvent.setup();
    renderAt('/teacher/final-test/all/waiting-for-mark');

    // row Nguyễn Văn An chỉ có skill WRITING → modal 1 nhóm
    const table = await screen.findByRole('table', { name: 'Bài HV chờ chấm' });
    const row = within(table).getByText('Nguyễn Văn An').closest('tr');
    expect(row).not.toBeNull();
    await user.click(within(row as HTMLElement).getByRole('button', { name: 'Đổi teacher' }));

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Chọn teacher mới')).toBeInTheDocument();
    expect(within(dialog).getByText('WRITING')).toBeInTheDocument();

    // chọn teacher (role radio) rồi Xác nhận
    await user.click(within(dialog).getByRole('radio', { name: /Trần Văn Đức/ }));
    await user.click(within(dialog).getByRole('button', { name: 'Xác nhận' }));

    // toast + GV ĐƯỢC ASSIGN cell cập nhật (mock state)
    expect(await screen.findByText('Đã gán teacher cho Nguyễn Văn An')).toBeInTheDocument();
    await waitFor(() => expect(within(table).getByText('Trần Văn Đức')).toBeInTheDocument());
    const assignedRow = within(table).getByText('Nguyễn Văn An').closest('tr');
    expect(assignedRow).toHaveTextContent('(W)');
  });

  it('skill chip mang trạng thái chấm (title) + popover DETAIL hover', async () => {
    const user = userEvent.setup();
    renderAt('/teacher/final-test/all/waiting-for-mark');

    const table = await screen.findByRole('table', { name: 'Bài HV chờ chấm' });
    // uft-8803: LISTENING chờ AI chấm (cho-ai-cham) + SPEAKING nộp thiếu (nop-thieu)
    expect(within(table).getByTitle('LISTENING — Chờ AI chấm')).toBeInTheDocument();
    expect(within(table).getByTitle('SPEAKING — Nộp thiếu')).toBeInTheDocument();

    // hover chips của đúng row Lê Văn C (2 row đều có LISTENING)
    const row = within(table).getByText('Lê Văn C').closest('tr');
    await user.hover(within(row as HTMLElement).getByRole('img', {
      name: /Tiến độ từng skill: LISTENING/,
    }));
    const detail = await screen.findByText('DETAIL');
    expect(detail).toBeInTheDocument();
    expect(screen.getByText('L · LISTENING')).toBeInTheDocument();
    // LISTENING + READING đều chờ AI chấm → 2 dòng trạng thái xanh
    expect(screen.getAllByText('Chờ AI chấm').length).toBe(2);
  });
});

describe('InMarking — Bài đang chấm lớp của tôi', () => {
  it('route in-marking → cột NGÀY NHẬN CHẤM + dòng fixture', async () => {
    renderAt('/teacher/final-test/me/in-marking');

    const table = await screen.findByRole('table', { name: 'Bài đang chấm lớp của tôi' });
    expect(within(table).getByText('NGÀY NHẬN CHẤM')).toBeInTheDocument();
    expect(within(table).getByText('TIẾN ĐỘ CHẤM BÀI')).toBeInTheDocument();
    expect(within(table).getByText('Đinh Văn E')).toBeInTheDocument();
    // action View + Copy link (CellViewTestAndCopyLink)
    expect(within(table).getAllByRole('button', { name: 'View' }).length).toBeGreaterThanOrEqual(2);
    expect(
      within(table).getAllByRole('button', { name: /Copy link/ }).length,
    ).toBeGreaterThanOrEqual(2);
    expect(screen.getByText('Tổng 2 bài test')).toBeInTheDocument();
  });
});

describe('Marked — Bài đã chấm lớp của tôi', () => {
  it('route marked → cột NGÀY GỬI HV + hành động View detail / Xem report', async () => {
    renderAt('/teacher/final-test/me/marked');

    const table = await screen.findByRole('table', { name: 'Bài đã chấm lớp của tôi' });
    expect(within(table).getByText('NGÀY GỬI HV')).toBeInTheDocument();
    expect(within(table).getByText('Hoàng Thị Khanh')).toBeInTheDocument();
    // 2 row × TableAction (View detail + Xem report)
    expect(within(table).getAllByRole('button', { name: 'View detail' })).toHaveLength(2);
    expect(within(table).getAllByRole('button', { name: 'Xem report' })).toHaveLength(2);
    expect(screen.getByText('Tổng 2 bài test')).toBeInTheDocument();
  });
});

describe('RequestReSubmit — Bài học viên bị trả lại', () => {
  it('route request-re-submit → skill chip trạng thái "Yêu cầu nộp lại" (inReSubmitMode)', async () => {
    renderAt('/teacher/final-test/me/request-re-submit');

    const table = await screen.findByRole('table', { name: 'Bài học viên bị trả lại' });
    expect(within(table).getByText('Đặng Thu Thảo')).toBeInTheDocument();
    // resolveSkillStatusKey: inReSubmitMode → nop-lai (2 row WRITING đều bị trả lại)
    expect(within(table).getAllByTitle('WRITING — Yêu cầu nộp lại').length).toBeGreaterThanOrEqual(2);
    expect(within(table).getByTitle('SPEAKING — Đã làm')).toBeInTheDocument();
    expect(screen.getByText('Tổng 2 bài test')).toBeInTheDocument();
  });
});

describe('TeacherStatistic — Quản lý teacher (stats)', () => {
  it('route teacher-statistic → đủ cột doltech + sort CHỜ CHẤM desc + meta last updated', async () => {
    renderAt('/teacher/final-test/all/teacher-statistic');

    const table = await screen.findByRole('table', {
      name: 'Quản lý teacher — thống kê chấm final test',
    });
    for (const col of [
      'TEACHER',
      'CHỜ CHẤM',
      'ĐANG CHẤM',
      'ĐÃ TRẢ HV',
      'HV NỘP',
      'ĐI CHẤM GIÙM',
      'TIME TRẢ TB',
      'TRỄ >3 NGÀY',
    ]) {
      expect(within(table).getByText(col)).toBeInTheDocument();
    }
    // sort default totalSkillWaitingForMark DESC → Trần Văn Đức (5+2=7) đầu tiên
    const firstRow = within(table).getAllByRole('row')[1];
    expect(firstRow).toHaveTextContent('Trần Văn Đức');
    // week statistic cell 'S/W:' 'O:' × 4 cột (CHỜ CHẤM/ĐANG CHẤM/HV NỘP/ĐI CHẤM GIÙM)
    // — cell hiển thị từng số: Trần Văn Đức S/W: 5, O: 2
    expect(within(firstRow).getAllByText('S/W:').length).toBe(4);
    expect(within(firstRow).getByText('5')).toBeInTheDocument();
    expect(within(firstRow).getByText('2')).toBeInTheDocument();
    expect(screen.getByText('Tổng 4 teacher')).toBeInTheDocument();

    // meta lastRedisSync (top-right) + search placeholder riêng của tab
    expect(screen.getByText(/Last updated/)).toBeInTheDocument();
    expect(
      screen.getByRole('searchbox', { name: 'Search by teacher or email' }),
    ).toBeInTheDocument();
  });

  it('nút "Giải thích dữ liệu" → modal giải thích (port ModalDataExplanation)', async () => {
    const user = userEvent.setup();
    renderAt('/teacher/final-test/all/teacher-statistic');

    await screen.findByRole('table', { name: 'Quản lý teacher — thống kê chấm final test' });
    await user.click(screen.getByRole('button', { name: /Giải thích dữ liệu/ }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Giải thích dữ liệu thống kê')).toBeInTheDocument();
    expect(within(dialog).getByText('Đi chấm giùm')).toBeInTheDocument();
    // jsdom không fire CSS animation-end (Modal unmount theo onAnimationEnd) —
    // click 'Đã hiểu' chỉ verify onOk gọi được, không assert đóng.
    await user.click(within(dialog).getByRole('button', { name: 'Đã hiểu' }));
  });
});

describe('Queue states — loading + empty + standalone props override', () => {
  it('loading → skeleton role=status (data-testid ft-table-loading)', () => {
    renderStandalone(<WaitingForMark loading rows={[]} />);
    expect(screen.getByTestId('ft-table-loading')).toBeInTheDocument();
    expect(screen.getByRole('status', { name: 'Đang tải dữ liệu' })).toBeInTheDocument();
  });

  it('4 queue có empty title riêng (props rows=[] + loading=false)', async () => {
    const { unmount } = renderStandalone(<WaitingForMark rows={[]} loading={false} />);
    expect(await screen.findByText('Không có bài test nào chờ chấm')).toBeInTheDocument();
    unmount();

    const inMarking = renderStandalone(<InMarking rows={[]} loading={false} />);
    expect(await inMarking.findByText('Không có bài test nào đang chấm')).toBeInTheDocument();
    inMarking.unmount();

    const marked = renderStandalone(<Marked rows={[]} loading={false} />);
    expect(await marked.findByText('Không có bài test nào đã chấm')).toBeInTheDocument();
    marked.unmount();

    const resubmit = renderStandalone(<RequestReSubmit rows={[]} loading={false} />);
    expect(await resubmit.findByText('Không có bài test nào bị trả lại')).toBeInTheDocument();
  });
});
