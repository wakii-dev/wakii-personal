// Tests referral-ops console — port 1:1 doltech referral-admin (KYC · rút tiền 5
// trạng thái + khiếu nại · chương trình · hành vi đáng ngờ). Pattern:
// sections/cs-ops/cs-ops.spec.tsx (fixture-first, userEvent switch tab + filter +
// row action duyệt). Data: src/data/referral-ops-*.ts mock (referral service wakii
// chưa có — same cs-ops spec).
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  REFERRAL_OPS_AREAS,
  ReferralOpsConsole,
  ReferralOpsConsolePage,
} from './ReferralOpsConsole.js';
import { KYC_SUB_TABS } from './KycTabs.js';
import { WITHDRAWAL_SUB_TABS } from './WithdrawalTabs.js';
import { PROGRAM_SUB_TABS } from './ProgramTabs.js';
import { SUSPICIOUS_SUB_TABS } from './SuspiciousTabs.js';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function renderConsole() {
  return render(
    <MemoryRouter initialEntries={['/referral-ops']}>
      <ReferralOpsConsole />
    </MemoryRouter>,
  );
}

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/referral-ops']}>
      <ReferralOpsConsolePage />
    </MemoryRouter>,
  );
}

async function switchArea(user: ReturnType<typeof userEvent.setup>, label: string) {
  await user.click(screen.getByRole('tab', { name: label }));
  await waitFor(() =>
    expect(screen.getByRole('tab', { name: label })).toHaveAttribute('aria-selected', 'true'),
  );
}

async function switchSub(user: ReturnType<typeof userEvent.setup>, label: string) {
  await user.click(screen.getByRole('tab', { name: label }));
  await waitFor(() =>
    expect(screen.getByRole('tab', { name: label })).toHaveAttribute('aria-selected', 'true'),
  );
}

describe('ReferralOpsConsole — outer tab bar (labels 1:1 doltech menu group)', () => {
  it('render đủ 4 area tab + a11y tablist/tab, mặc định KYC Chờ duyệt', () => {
    renderConsole();

    const tablists = screen.getAllByRole('tablist');
    // outer Tabs + SubTabBar KYC đang active
    const outerLabels = REFERRAL_OPS_AREAS.map((a) => a.label);
    for (const label of outerLabels) {
      expect(screen.getByRole('tab', { name: label })).toBeInTheDocument();
    }
    // sub-tab mặc định = lá đầu group Định danh
    const waitingTab = screen.getByRole('tab', { name: 'Chờ duyệt' });
    expect(waitingTab).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByTestId('referral-ops-console')).toBeInTheDocument();
    expect(tablists.length).toBeGreaterThanOrEqual(2);
  });

  it('sub-tab → menuId doltech (activeKey getLayout từng page)', () => {
    expect(KYC_SUB_TABS.map((t) => t.menuId)).toEqual([
      'waiting_for_approval_identify_account_management',
      'rejected_identify_account_management',
      'approved_identify_account_management',
    ]);
    expect(WITHDRAWAL_SUB_TABS.map((t) => t.menuId)).toEqual([
      'withdrawal_request_pending',
      'withdrawal_request_transferred',
      'withdrawal_request_complaint',
      'withdrawal_request_payment_account_invalid',
      'withdrawal_request_completed',
      'withdrawal_request_all',
    ]);
    expect(PROGRAM_SUB_TABS.map((t) => t.menuId)).toEqual([
      'program_management',
      'user_group_management',
    ]);
    expect(SUSPICIOUS_SUB_TABS.map((t) => t.menuId)).toEqual([
      'suspicious_activity_by_ec',
      'suspicious_activity_by_user',
    ]);
  });
});

describe('ReferralOpsConsole — KYC Định danh (identity-management port)', () => {
  it('tab Chờ duyệt: bảng đủ cột + search theo tên/sdt/email + footer "N người"', async () => {
    renderConsole();

    for (const header of [
      'người dùng',
      'ngày sinh/giới tính',
      'Đối tượng',
      'nghề nghiệp/công ty',
      'lý do tham gia',
      'Ngày tạo tài khoản',
      'Ngày gửi định danh',
    ]) {
      expect(screen.getByText(header)).toBeInTheDocument();
    }
    expect(await screen.findByText('Nguyễn Hồng Lan')).toBeInTheDocument();
    expect(screen.getByText('Trần Quốc Tuấn')).toBeInTheDocument();
    expect(screen.getByText('Lê Thu Thanh')).toBeInTheDocument();
    expect(screen.getByText('3 người')).toBeInTheDocument();
    // KOL chưa xác thực nghề nghiệp — flag 'Chưa xác thực nghề nghiệp'
    expect(screen.getByText('Chưa xác thực nghề nghiệp')).toBeInTheDocument();

    const user = userEvent.setup();
    await user.type(screen.getByRole('textbox', { name: 'Tìm theo tên, sdt, email' }), '0912777888{enter}');
    expect(await screen.findByText('Trần Quốc Tuấn')).toBeInTheDocument();
    expect(screen.queryByText('Nguyễn Hồng Lan')).not.toBeInTheDocument();
    // footer 'N người' = tổng tab (doltech totalElements theo page server-side —
    // search wakii client-side trong StandardTable, footer giữ tổng tab: gap nhỏ)
    expect(screen.getByText('3 người')).toBeInTheDocument();
  });

  it('Duyệt: View → drawer thông tin cần duyệt + ảnh CCCD → Duyệt → confirm → sang tab Đã duyệt', async () => {
    const user = userEvent.setup();
    renderConsole();
    await screen.findByText('Nguyễn Hồng Lan');

    await user.click(screen.getByRole('button', { name: 'View định danh Nguyễn Hồng Lan' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Định danh chờ duyệt')).toBeInTheDocument();
    expect(within(dialog).getByText('thông tin cần duyệt')).toBeInTheDocument();
    expect(within(dialog).getByAltText('ic-front-image')).toBeInTheDocument();
    expect(within(dialog).getByAltText('ic-back-image')).toBeInTheDocument();
    expect(within(dialog).getByText('Thông tin tài khoản')).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: 'Duyệt' }));
    // Modal confirm (ModalPortalConfirmGeneral parity — mission yêu cầu)
    const confirm = await screen.findByRole('dialog', { name: 'Duyệt định danh' });
    await user.click(within(confirm).getByRole('button', { name: 'OK' }));

    // row rời tab Chờ duyệt
    expect(await screen.findByText('2 người')).toBeInTheDocument();

    // sang tab Đã duyệt — Nguyễn Hồng Lantern xuất hiện với cột 'Ngày duyệt'
    await switchSub(user, 'Đã duyệt');
    expect(screen.getByText('Ngày duyệt')).toBeInTheDocument();
    expect(await screen.findByText('Nguyễn Hồng Lan')).toBeInTheDocument();
  });

  it('Từ chối: chọn lý do → Xác nhận từ chối → sang tab Bị từ chối kèm lý do', async () => {
    const user = userEvent.setup();
    renderConsole();
    await screen.findByText('Trần Quốc Tuấn');

    await user.click(screen.getByRole('button', { name: 'View định danh Trần Quốc Tuấn' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Từ chối' }));

    const reject = await screen.findByRole('dialog', { name: 'Từ chối định danh — Trần Quốc Tuấn' });
    // chưa chọn lý do → nút confirm disable
    expect(within(reject).getByRole('button', { name: 'Xác nhận từ chối' })).toBeDisabled();
    await user.click(within(reject).getByRole('combobox', { name: 'Lý do từ chối' }));
    await user.click(screen.getByRole('option', { name: 'CCCD đã hết hạn sử dụng' }));
    await user.click(within(reject).getByRole('button', { name: 'Xác nhận từ chối' }));

    expect(await screen.findByText('2 người')).toBeInTheDocument();

    await switchSub(user, 'Bị từ chối');
    expect(screen.getByText('Ngày từ chối')).toBeInTheDocument();
    expect(await screen.findByText('Trần Quốc Tuấn')).toBeInTheDocument();
    // 2 row cùng lý do (ic-5022 mock EXPIRED_CARD + ic-5002 vừa từ chối)
    expect(screen.getAllByText('CCCD đã hết hạn sử dụng').length).toBe(2);
  });
});

describe('ReferralOpsConsole — Yêu cầu rút tiền (withdrawal-request port)', () => {
  it('tab Chờ xử lý: cột theo columns hook + 2 row mock', async () => {
    const user = userEvent.setup();
    renderConsole();
    await switchArea(user, 'Yêu cầu rút tiền');

    for (const header of ['người dùng', 'số tiền', 'hình thức', 'ngày yêu cầu']) {
      expect(screen.getByText(header)).toBeInTheDocument();
    }
    // pending không có 'trạng thái' (chỉ type all) — header tồn tại duy nhất ở 'Tất cả yêu cầu'
    expect(screen.queryByText('trạng thái')).not.toBeInTheDocument();
    expect(await screen.findByText('1,250,000đ')).toBeInTheDocument();
    expect(screen.getByText('500,000đ')).toBeInTheDocument();
    expect(screen.getByText('Ngân hàng')).toBeInTheDocument();
    expect(screen.getByText('Momo')).toBeInTheDocument();
    expect(screen.getByText('2 yêu cầu')).toBeInTheDocument();
  });

  it('Xác nhận chuyển tiền: View → ModalCashRequest → Xác nhận chuyển tiền → confirm → sang Đã chuyển tiền', async () => {
    const user = userEvent.setup();
    renderConsole();
    await switchArea(user, 'Yêu cầu rút tiền');
    await screen.findByText('Nguyễn Hồng Lan');

    await user.click(screen.getByRole('button', { name: 'View yêu cầu rút tiền Nguyễn Hồng Lan' }));
    const cash = await screen.findByRole('dialog', { name: 'Yêu cầu rút tiền' });
    expect(within(cash).getByText('thông tin người dùng')).toBeInTheDocument();
    expect(within(cash).getByText('chi tiết yêu cầu')).toBeInTheDocument();
    expect(within(cash).getByText('Chuyển khoản ngân hàng')).toBeInTheDocument();
    expect(within(cash).getByText('Vietcombank')).toBeInTheDocument();

    await user.click(within(cash).getByRole('button', { name: 'Xác nhận chuyển tiền' }));
    const confirm = await screen.findByRole('dialog', { name: 'Xác nhận chuyển tiền' });
    await user.click(within(confirm).getByRole('button', { name: 'Hoàn thành' }));

    expect(await screen.findByText('1 yêu cầu')).toBeInTheDocument();

    await switchSub(user, 'Đã chuyển tiền');
    expect(screen.getByText('ngày chuyển tiền')).toBeInTheDocument();
    expect(await screen.findByText('Nguyễn Hồng Lan')).toBeInTheDocument();
    // 'bởi Admin Referral' — sub của cột ngày chuyển tiền (3 row đã chuyển)
    expect(screen.getAllByText('bởi Admin Referral').length).toBe(3);
  });

  it('tab Tất cả yêu cầu: cột trạng thái + filter Trạng thái + khiếu nại hiển thị', async () => {
    const user = userEvent.setup();
    renderConsole();
    await switchArea(user, 'Yêu cầu rút tiền');
    await screen.findByText('Nguyễn Hồng Lan');
    await switchSub(user, 'Tất cả yêu cầu');

    expect(screen.getByText('trạng thái')).toBeInTheDocument();
    // 2 row REQUEST_COMPLAINT + 2 row COMPLETED trong mock
    expect((await screen.findAllByText('Đang khiếu nại')).length).toBe(2);
    expect(screen.getAllByText('Hoàn thành').length).toBe(2);

    await user.click(screen.getByRole('combobox', { name: 'Lọc Trạng thái' }));
    await user.click(screen.getByRole('option', { name: 'Đang khiếu nại' }));

    // cột 'khiếu nại' hidden ở type 'all' (parity columns hook) — assert qua pill + footer;
    // useMockLatency 150ms sau filter → waitFor pills render đủ (2 pill + label select)
    expect(await screen.findByText('2 yêu cầu')).toBeInTheDocument(); // 2 row khiếu nại mock
    await waitFor(() => expect(screen.getAllByText('Đang khiếu nại')).toHaveLength(3));
  });
});

describe('ReferralOpsConsole — Hành vi đáng ngờ (suspicious-activity port)', () => {
  it('tab Theo EC: cột ec + trạng thái Chưa xử lý/Đã xử lý', async () => {
    const user = userEvent.setup();
    renderConsole();
    await switchArea(user, 'Hành vi đáng ngờ');

    for (const header of ['ec', 'hành vi đáng ngờ', 'ngày phát hiện', 'trạng thái', 'ngày xử lý']) {
      expect(screen.getByText(header)).toBeInTheDocument();
    }
    expect(await screen.findByText('EC Minh Thư')).toBeInTheDocument();
    expect(screen.getByText('EC Quốc Bảo')).toBeInTheDocument();
    expect(screen.getByText('Chưa xử lý')).toBeInTheDocument();
    expect(screen.getByText('Đã xử lý')).toBeInTheDocument();
    expect(screen.getByText('2 sự kiện')).toBeInTheDocument();
  });

  it('Đã xử lý: View → drawer → Đã xử lý → confirm → row chuyển Đã xử lý', async () => {
    const user = userEvent.setup();
    renderConsole();
    await switchArea(user, 'Hành vi đáng ngờ');
    await screen.findByText('EC Minh Thư');

    await user.click(screen.getByRole('button', { name: 'View hành vi đáng ngờ EC Minh Thư' }));
    const drawer = await screen.findByRole('dialog');
    expect(within(drawer).getByText('Hành vi đáng ngờ theo EC')).toBeInTheDocument();
    expect(within(drawer).getByText('Thông tin chung về hành vi đáng ngờ')).toBeInTheDocument();
    expect(within(drawer).getByText('Người dùng liên quan')).toBeInTheDocument();

    await user.click(within(drawer).getByRole('button', { name: 'Đã xử lý' }));
    const confirm = await screen.findByRole('dialog', { name: 'Đánh dấu đã xử lý' });
    await user.click(within(confirm).getByRole('button', { name: 'Xác nhận' }));

    // cả 2 row EC đều Đã xử lý (sa-9101 vừa xử lý + sa-9102 có sẵn)
    expect(await screen.findByText('2 sự kiện')).toBeInTheDocument();
    expect(screen.getAllByText('Đã xử lý').length).toBeGreaterThanOrEqual(2);
  });
});

describe('ReferralOpsConsole — Chương trình giới thiệu (program-management port)', () => {
  it('Quản lý chương trình: đủ cột + pill trạng thái + row action theo status', async () => {
    const user = userEvent.setup();
    renderConsole();
    await switchArea(user, 'Chương trình giới thiệu');

    for (const header of [
      'tên chương trình',
      'Loại chương trình / áp dụng cho',
      'thời gian diễn ra',
      'giảm giá',
      'tiền thưởng',
      'thời gian chờ trả thưởng',
      'HSD của mã cá nhân',
      'mã cá nhân phát hành',
      'mã cá nhân user đã tạo',
      'mã cá nhân đã trả thưởng',
      'mã chung đã trả thưởng',
      'ngày tạo chương trình',
      'last modified',
    ]) {
      expect(screen.getByText(header)).toBeInTheDocument();
    }
    expect(await screen.findByText('Referral Thu Đông 2026')).toBeInTheDocument();
    expect(screen.getAllByText('Đang diễn ra').length).toBe(2); // 2 program ONGOING
    expect(screen.getByText('Sắp diễn ra')).toBeInTheDocument();
    expect(screen.getByText('Đã kết thúc')).toBeInTheDocument();
    // action theo status — UPCOMING Xóa, ONGOING Kết thúc sớm
    expect(screen.getByRole('button', { name: 'Kết thúc sớm Referral Thu Đông 2026' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Xóa Referral Xuân 2027 — Công khai' })).toBeInTheDocument();
  });

  it('Kết thúc sớm: confirm → pill Kết thúc sớm', async () => {
    const user = userEvent.setup();
    renderConsole();
    await switchArea(user, 'Chương trình giới thiệu');
    await screen.findByText('Referral Thu Đông 2026');

    await user.click(screen.getByRole('button', { name: 'Kết thúc sớm Referral Thu Đông 2026' }));
    const confirm = await screen.findByRole('dialog', { name: 'Kết thúc sớm chương trình' });
    await user.click(within(confirm).getByRole('button', { name: 'Kết thúc sớm' }));

    // row pg-6001 chuyển EARLY_ENDED — pill 'Kết thúc sớm' trong đúng row đó
    // (row action 'Kết thúc sớm' của pg-6002 ONGOING + modal đang close-animate
    // vẫn còn trong DOM jsdom → assert scoped theo row)
    const row = screen.getByText('Referral Thu Đông 2026').closest('tr');
    expect(row?.textContent).toContain('Kết thúc sớm');
  });

  it('Quản lý nhóm người dùng: CellGroupName + filter Chương trình áp dụng = Không', async () => {
    const user = userEvent.setup();
    renderConsole();
    await switchArea(user, 'Chương trình giới thiệu');
    await screen.findByText('Referral Thu Đông 2026');
    await switchSub(user, 'Quản lý nhóm người dùng');

    expect(screen.getByText('tên nhóm')).toBeInTheDocument();
    expect(screen.getByText('chương trình đặc biệt đang áp dụng')).toBeInTheDocument();
    expect(await screen.findByText('34 người dùng')).toBeInTheDocument();
    expect(screen.getByText('Referral ĐH Hoa Sen — Nhóm GV liên kết')).toBeInTheDocument();

    await user.click(screen.getByRole('combobox', { name: 'Lọc Chương trình áp dụng' }));
    await user.click(screen.getByRole('option', { name: 'Không' }));

    expect(await screen.findByText('KOL TikTok học tiếng Anh')).toBeInTheDocument();
    expect(screen.queryByText('Nhóm giáo viên ĐH Hoa Sen')).not.toBeInTheDocument();
    expect(screen.getByText('2 nhóm')).toBeInTheDocument();
  });
});

describe('ReferralOpsConsolePage — shell (header + sider referral-admin parity)', () => {
  it('header page-info theo sub-tab active + sider menu mở group Yêu cầu rút tiền', async () => {
    const user = userEvent.setup();
    renderPage();

    const header = screen.getByRole('banner');
    const sider = screen.getByRole('navigation', { name: 'Sidebar teacher' });
    // mặc định KYC chờ duyệt (title + description doltech trùng nhau → getAllByText)
    expect(within(header).getAllByText('Chờ duyệt').length).toBeGreaterThan(0);
    // group KYC chưa mở (GroupItemLink chỉ mở khi click) — click để expand
    await user.click(within(sider).getByText('Định danh tài khoản'));
    expect(within(sider).getByText('Bị từ chối')).toBeInTheDocument();

    // mở group Yêu cầu rút tiền trong sider (GroupItemLink toggle)
    await user.click(within(sider).getByText('Yêu cầu rút tiền'));
    expect(within(sider).getByText('Tất cả yêu cầu')).toBeInTheDocument();

    // đổi area + sub-tab qua console → header sync (doltech getLayout activeKey)
    await switchArea(user, 'Yêu cầu rút tiền');
    await switchSub(user, 'Chờ xử lý');
    await waitFor(() =>
      expect(within(header).getAllByText('Chờ xử lý').length).toBeGreaterThan(0),
    );
  });
});
