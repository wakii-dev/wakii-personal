// Referral user portal /referral/* (HOI-12) — contract tests theo mandate:
//   1. Sider items match menu doltech (Referral overview / Redemption /
//      My profile + footer items).
//   2. Code table render fixture rows với status chips.
//   3. Withdraw modal toggle MoMo↔bank form fields.
//   4. Reward balance pending/available split.
//   (+ portal internal state routing + fixture fallback khi service chưa có.)
// Pattern provider + stub fetch: mirror lms-dashboard.test.tsx.
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  REFERRAL_MENU_GROUPS,
  ReferralSider,
} from '../src/components/referral/ReferralSider';
import { CodeTable, TransactionTable } from '../src/components/referral/CodeTable';
import { RewardBalance } from '../src/components/referral/RewardBalance';
import { WithdrawModal } from '../src/components/referral/WithdrawModal';
import { ReferralPortalPage } from '../src/pages/referral/ReferralPortalPage';
import {
  FIXTURE_REFERRAL_OVERVIEW,
  FIXTURE_REFERRAL_REDEMPTION,
} from '../src/pages/referral/referral-fixtures';
import { makeStore } from '../src/auth/store';

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

const ENVELOPE_404 = {
  error: { code: 'NOT_FOUND', message: 'referral service not deployed yet', requestId: null, details: null },
};

/** Mount đầy đủ provider (redux + react-query + router). */
function renderWithProviders(ui: React.ReactElement, { route = '/referral' } = {}) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <Provider store={makeStore()}>
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={[route]}>{ui}</MemoryRouter>
      </QueryClientProvider>
    </Provider>,
  );
}

/** Stub fetch → 404 envelope (service chưa deploy) — fixture fallback path. */
function stubFetch404() {
  const fetchMock = vi.fn((_input: RequestInfo | URL, _init?: RequestInit) =>
    Promise.resolve(jsonResponse(404, ENVELOPE_404)),
  );
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  vi.unstubAllGlobals();
});

// ─── 1. Sider — cấu trúc menu parity doltech ──────────────────────────────────

describe('ReferralSider — menu items parity doltech (HOI-12 contract)', () => {
  it('2 nhóm main/footer đúng nhãn doltech; My profile nằm footer (wakii re-root /referral/*)', () => {
    expect(REFERRAL_MENU_GROUPS.map((g) => g.id)).toEqual(['main', 'footer']);

    const main = REFERRAL_MENU_GROUPS[0].items;
    // doltech: tong_quan_referral "Tổng quan Referral" + quan_ly_tien_thuong
    // "Quản lý tiền thưởng" (paths /manage/* → wakii /referral/*)
    expect(main.map((i) => i.id)).toEqual(['tong_quan_referral', 'quan_ly_tien_thuong']);
    expect(main.map((i) => i.label)).toEqual(['Tổng quan Referral', 'Quản lý tiền thưởng']);
    expect(main.map((i) => i.path)).toEqual(['/referral', '/referral/redemption']);

    const footer = REFERRAL_MENU_GROUPS[1].items;
    expect(footer.map((i) => i.label)).toEqual([
      'Thông tin tài khoản', // My profile (doltech /manage/my-profile)
      'Chương trình và chính sách', // doltech footer item
      'Thông tin về DOL', // doltech footer item
    ]);
    expect(footer.map((i) => i.path)).toEqual([
      '/referral/profile',
      '/referral/policies',
      '/referral/about-dol',
    ]);
  });

  it('render đủ 5 nút menu + AccountButtonSidebar khi có user', () => {
    renderWithProviders(
      <ReferralSider userInfo={{ name: 'Nguyễn Văn Referrer' }} />,
    );
    for (const id of [
      'tong_quan_referral',
      'quan_ly_tien_thuong',
      'thong_tin_tai_khoan',
      'chuong_trinh_va_chinh_sach',
      'thong_tin_ve_dol',
    ]) {
      expect(screen.getByTestId(`referral-sider-item-${id}`)).toBeInTheDocument();
    }
    // AccountButtonSidebar port: tên user + caption "Thông tin tài khoản"
    expect(screen.getByTestId('referral-sider-account-button')).toHaveTextContent(
      'Nguyễn Văn Referrer',
    );
    expect(screen.getAllByText('Thông tin tài khoản').length).toBeGreaterThanOrEqual(2);
  });

  it('item active mang aria-current=page', () => {
    renderWithProviders(<ReferralSider activePath="/referral/redemption" />);
    expect(screen.getByTestId('referral-sider-item-quan_ly_tien_thuong')).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(screen.getByTestId('referral-sider-item-tong_quan_referral')).not.toHaveAttribute(
      'aria-current',
    );
  });
});

// ─── 2. CodeTable — fixture rows + status chips ───────────────────────────────

describe('CodeTable — render fixture rows với status chips', () => {
  it('đủ cột doltech + rows fixture: tên, mã, hạn, STT', () => {
    renderWithProviders(
      <CodeTable rows={FIXTURE_REFERRAL_OVERVIEW.redemptions.content} />,
    );
    // Cột doltech useReferralCodeManagementListingTableColumns
    for (const title of [
      'STT',
      'Người được giới thiệu',
      'mã giới thiệu',
      'Trạng thái',
      'Ngày tạo',
      'tiền thưởng',
    ]) {
      expect(screen.getByText(title)).toBeInTheDocument();
    }
    expect(screen.getByText('Trần Học Viên A')).toBeInTheDocument();
    expect(screen.getByText('DOL-A1B2C3')).toBeInTheDocument();
    expect(screen.getByText('Hạn: 15/11/2026')).toBeInTheDocument();
    // STT = size*page + index + 1 (TableCellContentOrder doltech)
    expect(screen.getByText('1')).toBeInTheDocument();
    expect(screen.getByText('0901234567')).toBeInTheDocument();
  });

  it('status chip đúng nhãn + tone màu doltech (info/success/warning/error)', () => {
    renderWithProviders(
      <CodeTable rows={FIXTURE_REFERRAL_OVERVIEW.redemptions.content} />,
    );
    // REFERRAL_REDEMPTION_STATUS_DISPLAY_NAME doltech
    expect(screen.getByText('Đã đăng ký học')).toBeInTheDocument(); // REGISTERED → info
    expect(screen.getByText('Đã đi học')).toBeInTheDocument(); // STUDYING → success
    expect(screen.getByText('Không liên hệ được')).toBeInTheDocument(); // CANNOT_CONTACT → warning
    expect(screen.getByText('Mã hết hạn')).toBeInTheDocument(); // EXPIRED → error
    // Tone dot: info + success + warning + error đều có mặt
    expect(screen.getByTestId('referral-status-chip-info')).toBeInTheDocument();
    expect(screen.getByTestId('referral-status-chip-success')).toBeInTheDocument();
    expect(screen.getByTestId('referral-status-chip-warning')).toBeInTheDocument();
    expect(screen.getByTestId('referral-status-chip-error')).toBeInTheDocument();
  });

  it('cột tiền thưởng theo amountStatus: + ELIGIBLE xanh, gần đủ + info chờ ngày', () => {
    renderWithProviders(
      <CodeTable rows={FIXTURE_REFERRAL_OVERVIEW.redemptions.content} />,
    );
    expect(screen.getByText('+500.000')).toBeInTheDocument(); // ELIGIBLE highlight
    expect(screen.getByText('Gần đủ điều kiện')).toBeInTheDocument(); // ALMOST_ELIGIBLE
    expect(screen.getByText('Không hợp lệ')).toBeInTheDocument(); // INVALID
    expect(screen.getByText('Chưa đủ điều kiện')).toBeInTheDocument(); // NOT_ELIGIBLE
    expect(
      screen.getAllByTestId('referral-money-info').length,
    ).toBeGreaterThanOrEqual(1); // "Chờ thêm 4 ngày nữa..."
  });

  it('TransactionTable — nhãn rút/nhận tiền + withdraw status chips', () => {
    renderWithProviders(
      <TransactionTable rows={FIXTURE_REFERRAL_REDEMPTION.transactions.content} />,
    );
    expect(screen.getByText('Nhận tiền thưởng')).toBeInTheDocument();
    expect(screen.getByText('Giới thiệu thành công Trần Học Viên A')).toBeInTheDocument();
    expect(screen.getAllByText('Rút tiền').length).toBeGreaterThanOrEqual(2);
    expect(
      screen.getAllByText('Đến tài khoản 0123456789 - Ngân hàng TMCP Ngoại thương Việt Nam').length,
    ).toBe(2); // 2 dòng DECREASE cùng tài khoản nhận
    // WITHDRAW_STATUS_DISPLAY_TEXT doltech
    expect(screen.getByText('Hoàn thành')).toBeInTheDocument(); // COMPLETED → success
    expect(screen.getByText('Chờ xử lý')).toBeInTheDocument(); // PENDING → neutral
    expect(screen.getByText('Đã chuyển tiền')).toBeInTheDocument(); // TRANSFERRED → info
    // số tiền: +500.000 / -1.500.000 / -3.000.000
    expect(screen.getByText('+500.000')).toBeInTheDocument();
    expect(screen.getByText('-1.500.000')).toBeInTheDocument();
    expect(screen.getByText('-3.000.000')).toBeInTheDocument();
  });
});

// ─── 3. WithdrawModal — toggle MoMo↔bank ─────────────────────────────────────

describe('WithdrawModal — MoMo↔bank toggle (ModalCashRequest port)', () => {
  const BANK_ACCOUNT = {
    id: 'pa-bank-1',
    type: 'BANK' as const,
    bankCode: 'VCB',
    bankShortName: 'VCB',
    bankName: 'Ngân hàng TMCP Ngoại thương Việt Nam',
    accountName: 'NGUYEN VAN REFERRER',
    accountNumber: '0123456789',
    isDefault: true,
  };

  async function openWithdrawFlow() {
    stubFetch404();
    renderWithProviders(
      <WithdrawModal accounts={[BANK_ACCOUNT]} totalBalanceAmount={4_500_000} />,
    );
    // Step input-money: thẻ số dư + label + amount input
    expect(screen.getByText('Yêu cầu rút tiền')).toBeInTheDocument();
    expect(screen.getByTestId('referral-withdraw-balance-card')).toHaveTextContent('4.500.000');
    expect(screen.getByTestId('referral-withdraw-amount')).toBeInTheDocument();
    expect(screen.getByText('Số tiền cần rút')).toBeInTheDocument();
  }

  it('step input-money hiển thị tài khoản đang chọn (HinhThucNhanTien)', async () => {
    await openWithdrawFlow();
    expect(screen.getByTestId('referral-withdraw-payment-method')).toHaveTextContent(
      'chuyển khoản ngân hàng',
    );
    expect(screen.getByText('VCB - Ngân hàng TMCP Ngoại thương Việt Nam')).toBeInTheDocument();
    expect(screen.getByText('0123456789')).toBeInTheDocument();
    expect(screen.getByText('NGUYEN VAN REFERRER')).toBeInTheDocument();
    expect(screen.getByText('Đổi hình thức')).toBeInTheDocument();
  });

  it('Đổi hình thức → 2 thẻ BANK/E_WALLET; thêm MoMo → form MoMo (không có field bank)', async () => {
    await openWithdrawFlow();
    // → select-bank-account (ChangeBankAccount port)
    await userEvent.setup().click(screen.getByText('Đổi hình thức'));
    expect(screen.getByText('Đổi hình thức nhận tiền')).toBeInTheDocument();
    expect(screen.getByTestId('referral-withdraw-account-bank')).toBeInTheDocument();
    // bank có sẵn → thẻ; momo chưa có → nút thêm (ButtonAddNewPayment port)
    expect(screen.getByTestId('referral-withdraw-add-momo')).toHaveTextContent(
      'Thêm thông tin MoMo',
    );

    // → input-momo (InputMoMoAccount + MoMoFormGroup port)
    await userEvent.setup().click(screen.getByTestId('referral-withdraw-add-momo'));
    expect(screen.getByText('Thêm tài khoản MoMo')).toBeInTheDocument();
    // Field MoMo: tên chủ tài khoản + SỐ ĐIỆN THOẠI (không phải số tài khoản thường)
    expect(screen.getByTestId('referral-momo-account-name')).toBeInTheDocument();
    expect(screen.getByTestId('referral-momo-account-number')).toBeInTheDocument();
    expect(screen.getByLabelText(/số điện thoại/i)).toBeInTheDocument();
    // KHÔNG có field của form bank
    expect(screen.queryByTestId('referral-bank-account-number')).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/chọn ngân hàng/i)).not.toBeInTheDocument();
  });

  it('từ trang MoMo back → edit bank: form bank có select ngân hàng + số TÀI KHOẢN', async () => {
    await openWithdrawFlow();
    await userEvent.setup().click(screen.getByText('Đổi hình thức'));
    await userEvent.setup().click(screen.getByTestId('referral-withdraw-add-momo'));
    // MoMo chưa có → back về input-money (doltech: momo ? select-bank : input-money)
    await userEvent.setup().click(screen.getByLabelText('Quay lại'));
    expect(screen.getByText('Yêu cầu rút tiền')).toBeInTheDocument();
    // Có account đang chọn → HinhThucNhanTien chỉ có "Đổi hình thức" (không có
    // link "Thêm ngân hàng" như doltech). Sang form bank qua edit thẻ BANK.
    await userEvent.setup().click(screen.getByText('Đổi hình thức'));
    await userEvent.setup().click(screen.getByLabelText('Chỉnh sửa'));
    expect(screen.getByText('Chỉnh sửa tài khoản ngân hàng')).toBeInTheDocument();
    expect(screen.getByLabelText(/chọn ngân hàng/i)).toBeInTheDocument();
    expect(screen.getByTestId('referral-bank-account-name')).toBeInTheDocument();
    expect(screen.getByTestId('referral-bank-account-number')).toBeInTheDocument();
    // KHÔNG có field MoMo
    expect(screen.queryByTestId('referral-momo-account-number')).not.toBeInTheDocument();
  });

  it('chọn MoMo (thẻ có sẵn) → HinhThucNhanTien hiển thị MoMo, submit → success', async () => {
    stubFetch404();
    renderWithProviders(
      <WithdrawModal
        accounts={[
          BANK_ACCOUNT,
          {
            id: 'pa-momo-1',
            type: 'E_WALLET',
            bankCode: 'MOMO',
            accountName: 'NGUYEN VAN REFERRER',
            accountNumber: '0909888777',
            isDefault: false,
          },
        ]}
        totalBalanceAmount={4_500_000}
      />,
    );
    await userEvent.setup().click(screen.getByText('Đổi hình thức'));
    // Chọn thẻ MoMo → selectedBankType = E_WALLET (doltech onSelectBank)
    await userEvent.setup().click(screen.getByTestId('referral-withdraw-account-momo'));
    await userEvent.setup().click(screen.getByLabelText('Quay lại'));
    // input-money giờ nhận tiền qua MoMo
    expect(screen.getByTestId('referral-withdraw-payment-method')).toHaveTextContent('MoMo');
    expect(screen.getByText('0909888777')).toBeInTheDocument();

    // Nhập số tiền + Xác nhận → success (ModalAlertReferralGeneral port)
    await userEvent.setup().type(screen.getByTestId('referral-withdraw-amount'), '500000');
    expect(screen.getByTestId('referral-modal-ok')).toBeEnabled();
    await userEvent.setup().click(screen.getByTestId('referral-modal-ok'));
    expect(screen.getByText('Đã gửi yêu cầu rút tiền')).toBeInTheDocument();
    expect(screen.getByText('500.000đ')).toBeInTheDocument();
  });
});

// ─── 4. RewardBalance — pending/available split ───────────────────────────────

describe('RewardBalance — pending/available split (StatisticCard port)', () => {
  it('2 thẻ doltech "tổng số tiền đã nhận" / "số dư hiện tại" + dòng pending', () => {
    renderWithProviders(<RewardBalance wallet={FIXTURE_REFERRAL_REDEMPTION.wallet} />);
    expect(screen.getByText('tổng số tiền đã nhận')).toBeInTheDocument();
    expect(screen.getByText('số dư hiện tại')).toBeInTheDocument();
    // Amount format THOUSAND_FORMAT doltech
    expect(screen.getByText('3.000.000')).toBeInTheDocument();
    expect(screen.getByText('4.500.000')).toBeInTheDocument();
    expect(screen.getAllByText('đồng').length).toBeGreaterThanOrEqual(2);
    // HOI-12 split: pending trong thẻ available
    expect(screen.getByTestId('reward-balance-pending')).toHaveTextContent(
      'trong đó 1.500.000 đồng đang chờ xử lý',
    );
  });

  it('pending = 0 → không render dòng split', () => {
    renderWithProviders(
      <RewardBalance wallet={{ totalWithdrawnAmount: 0, totalPendingAmount: 0, totalBalanceAmount: 0 }} />,
    );
    expect(screen.queryByTestId('reward-balance-pending')).not.toBeInTheDocument();
  });
});

// ─── 5. Portal — internal state routing + fixture fallback ────────────────────

describe('ReferralPortalPage — shell tự chứa (internal state routing)', () => {
  it('fetch 404 (service chưa deploy) → render đầy đủ từ fixture', async () => {
    stubFetch404();
    renderWithProviders(<ReferralPortalPage syncLocation={false} />);
    // Overview mặc định: header + banner + stats + bảng ("Tổng quan Referral"
    // xuất hiện ở cả sider item + page header)
    await waitFor(() => {
      expect(screen.getAllByText('Tổng quan Referral').length).toBeGreaterThanOrEqual(2);
    });
    await waitFor(() => {
      expect(screen.getByText('Trần Học Viên A')).toBeInTheDocument();
    });
    expect(screen.getByText('Giới thiệu thành công')).toBeInTheDocument();
    expect(screen.getByText('Tiền gần đủ điều kiện')).toBeInTheDocument();
    expect(screen.getByText('Tạo mã giới thiệu')).toBeInTheDocument();
  });

  it('click sider → switch section nội bộ overview → redemption → profile', async () => {
    stubFetch404();
    renderWithProviders(<ReferralPortalPage syncLocation={false} />);

    // → Quản lý tiền thưởng (header + sider item đều có nhãn này)
    await userEvent.setup().click(screen.getByTestId('referral-sider-item-quan_ly_tien_thuong'));
    await waitFor(() => {
      expect(screen.getAllByText('Quản lý tiền thưởng').length).toBeGreaterThanOrEqual(2);
    });
    expect(screen.getByText('Yêu cầu rút tiền')).toBeInTheDocument();
    expect(screen.getByText('tổng số tiền đã nhận')).toBeInTheDocument();
    expect(screen.getAllByText('Rút tiền').length).toBeGreaterThanOrEqual(2); // 2 dòng DECREASE

    // → Thông tin tài khoản (My profile)
    await userEvent.setup().click(screen.getByTestId('referral-sider-item-thong_tin_tai_khoan'));
    await waitFor(() => {
      expect(screen.getByText('Thông tin cá nhân')).toBeInTheDocument();
    });
    expect(screen.getByText('Thay đổi mật khẩu')).toBeInTheDocument();
    expect(screen.getByText('Tài khoản nhận tiền')).toBeInTheDocument();
    expect(screen.getByText('Đăng xuất')).toBeInTheDocument();
    // tên user: InfoItem tab + AccountButtonSidebar sider
    expect(screen.getAllByText('Nguyễn Văn Referrer').length).toBeGreaterThanOrEqual(2);

    // → về Tổng quan Referral
    await userEvent.setup().click(screen.getByTestId('referral-sider-item-tong_quan_referral'));
    await waitFor(() => {
      expect(screen.getAllByText('Tổng quan Referral').length).toBeGreaterThanOrEqual(2);
    });
  });

  it('fetcher gọi đúng hợp đồng tương lai /api/referral/v1/*', async () => {
    const fetchMock = stubFetch404();
    renderWithProviders(<ReferralPortalPage syncLocation={false} />);
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    const urls = fetchMock.mock.calls.map((c) => String(c[0]));
    expect(urls.some((u) => u.includes('/api/referral/v1/overview'))).toBe(true);
    expect(urls.some((u) => u.includes('/api/referral/v1/profile'))).toBe(true);
  });
});
