// Tests marking console — port 1:1 doltech marking tools (entrance queue + manage by
// company + AI streaming marking). Pattern: sections/cs-ops/cs-ops.spec.tsx (fixture-first,
// userEvent tab/segmented switch + filter + row action + drawer flow). Data: src/data/
// marking-*.ts mock (LMS/entrance service wakii chưa có — same cs-ops spec).
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it } from 'vitest';
import { MARKING_TABS, MarkingConsole, MarkingConsolePage } from './MarkingConsole.js';
import { ENTRANCE_QUEUES } from './EntranceQueueTab.js';
import { AiMarkingTab } from './AiMarkingTab.js';
import { ManageByCompanyTab } from './ManageByCompanyTab.js';
import { AI_STREAM_STEPS } from '../../data/marking-ai.js';

afterEach(() => {
  cleanup();
});

function renderConsole() {
  return render(
    <MemoryRouter initialEntries={['/marking']}>
      <MarkingConsole />
    </MemoryRouter>,
  );
}

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/marking']}>
      <MarkingConsolePage />
    </MemoryRouter>,
  );
}

async function switchTab(user: ReturnType<typeof userEvent.setup>, label: string) {
  await user.click(screen.getByRole('tab', { name: label }));
  await waitFor(() =>
    expect(screen.getByRole('tab', { name: label })).toHaveAttribute('aria-selected', 'true'),
  );
}

async function switchQueue(user: ReturnType<typeof userEvent.setup>, label: string) {
  await user.click(screen.getByRole('radio', { name: label }));
  await waitFor(() =>
    expect(screen.getByRole('radio', { name: label })).toHaveAttribute('aria-checked', 'true'),
  );
}

describe('MarkingConsole — tab bar (labels 1:1 doltech)', () => {
  it('render đủ 3 tab với label doltech + a11y tablist/tab', () => {
    renderConsole();

    const tablist = screen.getByRole('tablist');
    const tabs = within(tablist).getAllByRole('tab');
    expect(tabs).toHaveLength(MARKING_TABS.length);
    for (const tab of MARKING_TABS) {
      expect(within(tablist).getByRole('tab', { name: tab.label })).toBeInTheDocument();
    }
    // tab mặc định 'entrance-queue'
    expect(tabs[0]).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tabpanel')).toBeInTheDocument();
  });

  it('mapping tab → menu id doltech (tatmMenu + manage-by-company + mid-final)', () => {
    expect(MARKING_TABS.map((t) => t.menuId)).toEqual([
      'USER_ENTRANCE_WFM',
      'manage_by_company_overall',
      'mid_final_test_ai_marking',
    ]);
  });
});

describe('MarkingConsole — tab Entrance marking queue (test-marker port)', () => {
  it('queue mặc định Đang chờ chấm — đủ cột + status vocabulary + action Nhận chấm', async () => {
    renderConsole();

    // 3 queue segment labels 1:1 menu TATM
    for (const queue of ENTRANCE_QUEUES) {
      expect(screen.getByRole('radio', { name: queue.label })).toBeInTheDocument();
    }
    for (const header of [
      'Contact name',
      'Contact ID',
      'Từ',
      'Test info',
      'Ngày nộp bài',
      'Status',
      'EC in charge',
    ]) {
      expect(screen.getByText(header)).toBeInTheDocument();
    }
    expect(await screen.findByText('Nguyễn Văn An')).toBeInTheDocument(); // uet-7101 SUBMITTED
    expect(screen.getByText('Trần Thị Bích')).toBeInTheDocument(); // uet-7102 SUBMITTED
    expect(screen.getByText('Bị system gỡ')).toBeInTheDocument(); // uet-7104 TAKEN_BY_SYSTEM
    expect(screen.getAllByText('4/4 sections')).toHaveLength(2); // uet-7101 + uet-7103
    // uet-7104 TAKEN_BY_SYSTEM — sub = ngày bị gỡ, không có progress (parity cell doltech)
    const takenRow = screen.getByText('Bị system gỡ').closest('tr');
    expect(takenRow?.textContent).not.toContain('sections');
    expect(screen.getAllByText('DOL English')).toHaveLength(3); // CellCompany 'Từ' (3 row DOL)
    expect(screen.getByText('UEF')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /Nhận chấm bài/ })).toHaveLength(4);
    // search placeholder doltech SharedTableListing verbatim
    expect(screen.getByRole('textbox', { name: 'Search by name, email, ID, phone' })).toBeInTheDocument();
  });

  it('cascade filter Program → Level (AllTestRightMenuFilter port)', async () => {
    const user = userEvent.setup();
    renderConsole();
    await screen.findByText('Nguyễn Văn An');

    await user.click(screen.getByRole('combobox', { name: 'Lọc Program' }));
    await user.click(screen.getByRole('option', { name: 'IELTS' }));
    expect(await screen.findByText('Trần Thị Bích')).toBeInTheDocument();
    expect(screen.queryByText('Phạm Thị D')).not.toBeInTheDocument(); // SAT

    // Level sub-filter theo program đã chọn
    await user.click(screen.getByRole('combobox', { name: 'Lọc Level' }));
    await user.click(screen.getByRole('option', { name: 'IELTS 4.0 - 5.0' }));
    expect(await screen.findByText('Trần Thị Bích')).toBeInTheDocument(); // uet-7102
    expect(screen.queryByText('Nguyễn Văn An')).not.toBeInTheDocument(); // 5.0-6.5
    expect(screen.getByText('1 bài')).toBeInTheDocument();
  });

  it('search không khớp → empty state', async () => {
    const user = userEvent.setup();
    renderConsole();
    await screen.findByText('Nguyễn Văn An');

    const search = screen.getByRole('textbox', { name: 'Search by name, email, ID, phone' });
    await user.type(search, 'gibberish-xyz{enter}');

    expect(await screen.findByText('Không có bài chờ chấm nào khớp bộ lọc')).toBeInTheDocument();
  });

  it('Nhận chấm → row chuyển sang queue Bài đang chấm của tôi (markedBy = tôi)', async () => {
    const user = userEvent.setup();
    renderConsole();
    await screen.findByText('Nguyễn Văn An');

    await user.click(screen.getByRole('button', { name: 'Nhận chấm bài Nguyễn Văn An' }));
    // row rời khỏi waiting
    await waitFor(() => expect(screen.queryByText('Nguyễn Văn An')).not.toBeInTheDocument());

    await switchQueue(user, 'Bài đang chấm của tôi');
    expect(await screen.findByText('Nguyễn Văn An')).toBeInTheDocument(); // uet-7101 chuyển IN_MARKING
    // marker = 'tôi' (CellStatus sub 'Marker: …') trên row vừa nhận
    const row = screen.getByText('Nguyễn Văn An').closest('tr');
    expect(row?.textContent).toContain('Đang chấm');
    expect(row?.textContent).toContain('Marker: TA Ngọc Hà');
    expect(screen.getByRole('button', { name: 'Chấm tiếp bài Nguyễn Văn An' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Chấm tiếp bài Đỗ Thanh Trúc' })).toBeInTheDocument();
  });

  it('Chấm tiếp → Drawer chấm theo part/skill (band + note) → Chấm xong chuyển Đã chấm xong', async () => {
    const user = userEvent.setup();
    renderConsole();
    await switchQueue(user, 'Bài đang chấm của tôi');
    await screen.findByText('Đỗ Thanh Trúc');

    await user.click(screen.getByRole('button', { name: 'Chấm tiếp bài Đỗ Thanh Trúc' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Chấm bài — Đỗ Thanh Trúc')).toBeInTheDocument();
    expect(within(dialog).getByText('Writing Task 1')).toBeInTheDocument();
    expect(within(dialog).getByText('Speaking Part 1&2&3')).toBeInTheDocument();
    // Task 1 đã có band preset 6.0 — 2 phần còn lại phải chọn band mới enable Chấm xong
    expect(within(dialog).getByRole('button', { name: 'Chấm xong' })).toBeDisabled();

    await user.click(within(dialog).getByRole('combobox', { name: 'Band Writing Task 2' }));
    await user.click(screen.getByRole('option', { name: '6.0' }));
    await user.click(within(dialog).getByRole('combobox', { name: 'Band Speaking Part 1&2&3' }));
    await user.click(screen.getByRole('option', { name: '6.5' }));

    const noteInput = within(dialog).getByRole('textbox', { name: 'Note Speaking Part 1&2&3' });
    await user.type(noteInput, 'Fluency ổn, Part 2 hơi ngắn.');

    await user.click(within(dialog).getByRole('button', { name: 'Chấm xong' }));
    // Drawer đóng qua exit animation (ui-kit unmount sau animation — pattern cs-ops)
    await waitFor(() => expect(dialog.className).toContain('bp-slide-out-right'));

    // row chuyển sang queue đã chấm xong
    await switchQueue(user, 'Đã chấm xong của tôi');
    expect(await screen.findByText('Đỗ Thanh Trúc')).toBeInTheDocument();
    expect(screen.getByText('Có chấm lại')).toBeInTheDocument(); // uet-7302 remarkRequestedBy
    expect(screen.getByText('EC: EC Thanh Trúc')).toBeInTheDocument();
    // row action xem lại bài chấm (view-only — doltech mở tab chi tiết)
    expect(screen.getByRole('button', { name: 'Xem bài chấm Đỗ Thanh Trúc' })).toBeInTheDocument();
  });

  it('Xem bài chấm (marked) — Drawer read-only hiển thị band từng part', async () => {
    const user = userEvent.setup();
    renderConsole();
    await switchQueue(user, 'Đã chấm xong của tôi');
    await screen.findByText('Hoàng Thị Khanh');

    await user.click(screen.getByRole('button', { name: 'Xem bài chấm Hoàng Thị Khanh' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Bài đã chấm — Hoàng Thị Khanh')).toBeInTheDocument();
    expect(within(dialog).getAllByText(/^Band \d\.\d$/).length).toBe(3);
    expect(within(dialog).getByText('Task achievement tốt.')).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: 'Chấm xong' })).not.toBeInTheDocument();
  });
});

describe('MarkingConsole — tab Manage by company (manage-by-company/[company] port)', () => {
  it('stats THỐNG KÊ scoped DOL English + trend % + bảng tất cả bài test', async () => {
    const user = userEvent.setup();
    renderConsole();
    await switchTab(user, 'Manage by company');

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
    // DOL_ENGLISH: 18 chờ chấm · 26h24m · trend round((95040-114000)/114000*100) = -17%
    expect(screen.getByText('18')).toBeInTheDocument();
    expect(screen.getByText('26h24m')).toBeInTheDocument();
    expect(screen.getByText('-17%')).toBeInTheDocument();
    expect(screen.getByText('Last 7 days')).toBeInTheDocument();
    expect(await screen.findByText('Nguyễn Văn An')).toBeInTheDocument(); // ct-dol-01
    expect(screen.getByText('SAT Diagnostic Test — Full Test')).toBeInTheDocument();
  });

  it('đổi công ty UEF → stats + bảng theo company (route param [company] port)', async () => {
    const user = userEvent.setup();
    renderConsole();
    await switchTab(user, 'Manage by company');
    await screen.findByText('Nguyễn Văn An');

    await user.click(screen.getByRole('combobox', { name: 'Chọn công ty đối tác' }));
    await user.click(screen.getByRole('option', { name: 'UEF' }));

    expect(await screen.findByText('7')).toBeInTheDocument(); // totalWaitingForMark UEF
    expect(screen.getByText('19h45m')).toBeInTheDocument();
    expect(screen.getByText('+15%')).toBeInTheDocument(); // (71100-61800)/61800 → +15%
    // bảng theo company — đợi mock latency 150ms render xong (2 row cùng test name)
    expect(await screen.findAllByText('UEF Placement Test — Full 4 skills')).toHaveLength(2);
    expect(screen.getByText('Ngô Quang Huy')).toBeInTheDocument();
    expect(screen.queryByText('SAT Diagnostic Test — Full Test')).not.toBeInTheDocument();
    expect(screen.queryByText('Nguyễn Văn An')).not.toBeInTheDocument();
  });
});

describe('MarkingConsole — tab Mid-final AI marking (mid-final-test port)', () => {
  // Streaming mock dùng setInterval — chạy REAL timers với intervalMs=30 (tổng
  // 6 step × 8 tick × 30ms ≈ 1.4s) + findBy timeout; fake timers treo user-event
  // (RTL asyncWrapper jest-detection không khớp vitest — đã bỏ hướng fake).
  function renderAi() {
    return render(
      <MemoryRouter initialEntries={['/marking']}>
        <AiMarkingTab intervalMs={30} />
      </MemoryRouter>,
    );
  }

  it('render queue + panels Task/Essay + nút Chấm bằng AI (chưa stream)', () => {
    renderAi();

    expect(screen.getByRole('combobox', { name: 'Chọn bài chấm AI' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Chấm bằng AI' })).toBeInTheDocument();
    expect(screen.getByText('Nhập đề thi IELTS Writing Task 2')).toBeInTheDocument();
    expect(
      screen.getByText('Nhập bài làm IELTS Writing Task 2 (để tránh user spam nên minimum từ là 250)'),
    ).toBeInTheDocument();
    expect(screen.getByText('289 từ')).toBeInTheDocument(); // Trần Thị Bích essay
  });

  it('thứ tự streaming step = parity subscription TR → CC → LR → GRA → Overall → Comments', () => {
    expect(AI_STREAM_STEPS.map((s) => s.key)).toEqual([
      'TR',
      'CC',
      'LR',
      'GRA',
      'OVERALL',
      'CORRECTIONS',
    ]);
  });

  it('Chấm bằng AI → streaming tiến trình + kết quả xuất hiện dần → đầy đủ khi xong', async () => {
    const user = userEvent.setup();
    renderAi();

    await user.click(screen.getByRole('button', { name: 'Chấm bằng AI' }));

    // streaming label + progress (window ~1.44s — findBy bắt được trong step đầu)
    expect(await screen.findByText(/AI đang chấm:/, {}, { timeout: 1000 })).toBeInTheDocument();
    expect(screen.getByRole('progressbar')).toBeInTheDocument();
    expect(document.querySelectorAll('.mk-ai-steps li')).toHaveLength(6); // step list
    // kết quả OVERALL CHƯA hiện khi đang stream (kết quả từng phần xuất hiện dần —
    // 'Major Corrections' chỉ ở Overall panel, step OVERALL xong lúc 1.2s)
    expect(screen.queryByText('Major Corrections')).not.toBeInTheDocument();

    // stream xong (6 step × 8 tick × 30ms = 1.44s) → kết quả đầy đủ
    // 'Band score: 6.5' ×3 = parity doltech: criteria panel CC + LR + Overall
    // (findAll trả về khi ≥1 — đợi thêm đủ 3 = Overall panel render xong)
    await screen.findAllByText('Band score: 6.5', {}, { timeout: 5000 });
    await waitFor(() => expect(screen.getAllByText('Band score: 6.5')).toHaveLength(3));
    expect(screen.getByText('Major Corrections')).toBeInTheDocument();
    expect(screen.getByText('Improvement Suggestions')).toBeInTheDocument();
    expect(screen.getByText('Positive Aspects')).toBeInTheDocument();
    // criteria panel 1:1 title + band từng phần (MarkingContentStreaming port)
    expect(screen.getByText('Task response (TR):')).toBeInTheDocument();
    expect(screen.getByText('Band score: 7.0')).toBeInTheDocument(); // TR panel
    // Comment panel render khi step CORRECTIONS xong (sau Overall) — đợi
    await screen.findByText(/Comment 1\b/, {}, { timeout: 5000 });
    // streaming label + progress tắt sau khi xong (criteria bars dùng Progress —
    // đếm qua DOM để tránh queryByRole throw khi multiple)
    expect(screen.queryByText(/AI đang chấm:/)).not.toBeInTheDocument();
    expect(document.querySelectorAll('[role="progressbar"]')).toHaveLength(4); // criteria bars
    expect(document.querySelector('.mk-ai-progress')).toBeNull(); // progress streaming block tắt
  });

  it('Comment carousel prev/next — MarkingComment port (disabled ở biên)', async () => {
    const user = userEvent.setup();
    renderAi();
    await user.click(screen.getByRole('button', { name: 'Chấm bằng AI' }));
    // stream xong = Comments panel render (correction 1/3)
    await screen.findByText(/Comment 1\b/, {}, { timeout: 5000 });

    expect(screen.getByRole('button', { name: 'Comment trước' })).toBeDisabled();
    expect(screen.getByText(/Comment 1\b/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Comment sau' }));
    expect(screen.getByText(/Comment 2\b/)).toBeInTheDocument();
    // correction 2 — DiffViewer original → corrected (đúng chuỗi corrected để distinct
    // khỏi dòng Major Corrections trong Overall panel) + explanation
    expect(
      screen.getByText('Many people take out loans or use credit cards without understanding interest rates.'),
    ).toBeInTheDocument();

    // bài 1 mock có 3 corrections — hết mảng mới disabled (MarkingComment canNext)
    await user.click(screen.getByRole('button', { name: 'Comment sau' }));
    expect(screen.getByText(/Comment 3\b/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Comment sau' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Comment trước' })).toBeEnabled();
  });

  it('GV override — sửa band + ghi chú → Xác nhận điểm GV ghi final (AI band hiển thị kèm)', async () => {
    const user = userEvent.setup();
    renderAi();
    await user.click(screen.getByRole('button', { name: 'Chấm bằng AI' }));
    // GV override section render khi stream xong hẳn (status AI_DONE — sau step Comments)
    const overallInput = await screen.findByRole('spinbutton', { name: 'Band GV Overall' }, { timeout: 5000 });
    await user.clear(overallInput);
    await user.type(overallInput, '7');
    const note = screen.getByRole('textbox', { name: 'Ghi chú của GV' });
    await user.type(note, 'Task achievement tốt hơn AI đánh giá — nâng band.');

    await user.click(screen.getByRole('button', { name: 'Xác nhận điểm GV' }));

    expect(screen.getByText('Đã ghi điểm GV')).toBeInTheDocument();
    // 'Band score: 7.0' ×2 = TR criteria panel (AI band 7.0) + Overall final GV band
    expect(screen.getAllByText('Band score: 7.0')).toHaveLength(2);
    expect(screen.getByText('(AI: 6.5)')).toBeInTheDocument();
  });

  it('Chấm bài mới — reset về queue chờ (ResultEssayChatGPT footer port)', async () => {
    const user = userEvent.setup();
    renderAi();
    await user.click(screen.getByRole('button', { name: 'Chấm bằng AI' }));
    // nút reset chỉ hiện khi stream xong hẳn (isDone)
    await screen.findByRole('button', { name: 'Chấm bài mới' }, { timeout: 5000 });

    await user.click(screen.getByRole('button', { name: 'Chấm bài mới' }));

    expect(screen.getByRole('button', { name: 'Chấm bằng AI' })).toBeInTheDocument();
    expect(screen.queryByText('Band score: 6.5')).not.toBeInTheDocument();
  });

  it('đổi bài trong queue → kết quả bài kia (queue có 2 bài mock)', async () => {
    const user = userEvent.setup();
    renderAi();

    await user.click(screen.getByRole('combobox', { name: 'Chọn bài chấm AI' }));
    await user.click(screen.getByRole('option', { name: 'Phạm Thị D — Mid Final Test — Writing Task 2' }));

    expect(screen.getByText('271 từ')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Chấm bằng AI' }));
    // bài 2: overall 6.0 + criteria TR/CC/LR 6.0 (GRA 5.5) → 'Band score: 6.0' ×4
    // sau khi stream xong — 1 waitFor timeout rộng (stream ~6 step × 8 tick,
    // waitFor mặc định 1s không đủ đợi tới panel cuối).
    await waitFor(() => expect(screen.getAllByText('Band score: 6.0')).toHaveLength(4), {
      timeout: 5000,
    });
  });
});

describe('MarkingConsolePage — shell (header + sider TATM parity)', () => {
  it('header page-info theo tab active + sider menu Entrance test', async () => {
    const user = userEvent.setup();
    renderPage();

    const header = screen.getByRole('banner');
    screen.getByRole('navigation', { name: 'Sidebar teacher' });
    // tab mặc định 'entrance-queue' → header title theo menuId USER_ENTRANCE_WFM
    expect(within(header).getByText('Đang chờ chấm')).toBeInTheDocument();

    await switchTab(user, 'Manage by company');
    expect(within(header).getByText('Overall')).toBeInTheDocument();

    await switchTab(user, 'Mid-final AI marking');
    expect(within(header).getByText('Mid-final AI marking')).toBeInTheDocument();
  });
});
