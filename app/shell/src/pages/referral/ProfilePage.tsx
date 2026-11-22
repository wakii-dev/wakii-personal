// ProfilePage — trang "Thông tin tài khoản" (port MyProfilePage doltech:
// libs/modules referral-user/my-profile/MyProfilePage.tsx + ProfileTabs):
//   card trắng 920px · cột menu trái (SidebarMenuItemClean1st): Thông tin cá
//   nhân / Thay đổi mật khẩu / Tài khoản nhận tiền — line — Đăng xuất · phải
//   là content tab active. Sub-page state 'update-bank'/'update-momo' như
//   doltech (page state của MyProfilePage).
//
// ⚠️ DIVERGENCE (auth) — doltech referral-user có email/password auth riêng:
//   tab "Thay đổi mật khẩu" (UpdateNewPasswordTabContent → POST /user/password)
//   và "Đăng xuất" (authManager.logout + reload) chạy trên portal-auth đó.
//   Wakii tái dùng session auth sẵn có: logout = logoutSession() của session
//   slice (pattern DashboardHeader LMS); form mật khẩu render 1:1 nhưng target
//   hợp đồng tương lai POST /api/referral/v1/profile/password (TODO khi svc có).
//   Update phone/email (OTP flows) chưa port — TODO.
import { useState } from 'react';
import { formatMoney, useReferralProfile, type ReferralPaymentAccount } from './referral-api';
import { FIXTURE_BANKS } from './referral-fixtures';
import { colorsV2, dolTextStyle, flexGap, verticalSpace } from '../../components/referral/referral-tokens';
import {
  DolButton,
  DolField,
  DolSelect,
  ModalHeaderChildPage,
  ModalOverlay,
} from '../../components/referral/referral-ui';
import {
  IconBank,
  IconCashCoins,
  IconInfoOutline,
  IconLogout,
  IconMomo,
  IconPenEdit,
  IconShield,
} from '../../components/referral/referral-icons';
import { MainHeaderActions } from './OverviewPage';
import { useAppDispatch } from '../../auth/store';
import { logoutSession } from '../../auth/session-slice';

const GENDER_CONTENT: Record<string, string> = { MALE: 'Nam', FEMALE: 'Nữ', OTHER: 'Khác' };
const JOB_CONTENT: Record<string, string> = {
  STUDENT: 'Học sinh/sinh viên',
  WORKER: 'Người đi làm',
  TEACHER: 'Giáo viên',
  PARTNER_SCHOOL_TEACHER: 'Giáo viên trường liên kết với DOL',
  KOL: 'KOL',
  OTHER: 'Khác',
};

type ProfilePageState = 'main-info' | 'update-bank' | 'update-momo';
type ProfileTab = 'personal-info' | 'change-password' | 'payment-account';

/** InfoItemContent port — dòng label/value (đủ InfoItemKyc: label mờ trên). */
function InfoItem({ label, value }: { label: string; value?: string | null }) {
  const empty = !value;
  return (
    <div style={{ display: 'grid', rowGap: 2 }}>
      <span style={{ ...dolTextStyle('regular/12-16', 'gray120'), textTransform: 'uppercase' }}>
        {label}
      </span>
      <span style={empty ? dolTextStyle('medium/14-20', 'gray80') : dolTextStyle('medium/14-20', 'gray180')}>
        {value || '-'}
      </span>
    </div>
  );
}

/** CardAddPaymentMethod / ButtonAddNewPayment port — thẻ tài khoản nhận tiền. */
function PaymentMethodCard({
  account,
  type,
  onEdit,
}: {
  account?: ReferralPaymentAccount | null;
  type: 'BANK' | 'E_WALLET';
  onEdit: () => void;
}) {
  const isMomo = type === 'E_WALLET';
  if (account) {
    return (
      <div
        data-testid={`referral-profile-account-${isMomo ? 'momo' : 'bank'}`}
        style={{
          ...flexGap(16),
          alignItems: 'center',
          padding: '16px 20px',
          borderRadius: 12,
          border: `1px solid ${colorsV2.gray20}`,
          backgroundColor: colorsV2.white100,
        }}
      >
        <span style={{ display: 'flex', color: colorsV2.gray120 }}>
          {isMomo ? <IconMomo size={24} /> : <IconBank size={24} />}
        </span>
        <span style={{ flex: 1, minWidth: 0 }}>
          <span style={{ display: 'block', ...dolTextStyle('medium/14-20', 'gray180') }}>
            {isMomo ? 'MoMo' : `${account.bankShortName} - ${account.bankName}`}
          </span>
          <span style={{ display: 'block', ...dolTextStyle('regular/12-20', 'textColorNeutralSecondary') }}>
            {account.accountNumber} · {account.accountName}
            {account.isDefault ? ' · Mặc định' : ''}
          </span>
        </span>
        <button
          type="button"
          aria-label="Chỉnh sửa"
          onClick={onEdit}
          style={{
            border: 'none',
            background: 'transparent',
            cursor: 'pointer',
            display: 'flex',
            color: colorsV2.primary100,
            padding: 4,
          }}
        >
          <IconPenEdit size={16} />
        </button>
      </div>
    );
  }
  return (
    <button
      type="button"
      onClick={onEdit}
      data-testid={`referral-profile-add-${isMomo ? 'momo' : 'bank'}`}
      style={{
        ...flexGap(12),
        alignItems: 'center',
        justifyContent: 'center',
        width: '100%',
        padding: '16px 20px',
        borderRadius: 12,
        border: `1px dashed ${colorsV2.gray60}`,
        backgroundColor: 'transparent',
        cursor: 'pointer',
        ...dolTextStyle('medium/14-20', 'gray180'),
      }}
    >
      <span style={{ display: 'flex', color: colorsV2.gray100 }}>
        {isMomo ? <IconMomo size={20} /> : <IconBank size={20} />}
      </span>
      {isMomo ? 'Thêm thông tin MoMo' : 'Thêm thông tin ngân hàng'}
    </button>
  );
}

export function ProfilePage() {
  const { data } = useReferralProfile();
  const dispatch = useAppDispatch();
  const [logoutOpen, setLogoutOpen] = useState(false);
  const [page, setPage] = useState<ProfilePageState>('main-info');
  const [activeTab, setActiveTab] = useState<ProfileTab>('personal-info');
  const [accounts, setAccounts] = useState<ReferralPaymentAccount[] | null>(null);
  const [bankForm, setBankForm] = useState<Partial<ReferralPaymentAccount>>({});
  const [momoForm, setMomoForm] = useState<Partial<ReferralPaymentAccount>>({});
  const [pwCurrent, setPwCurrent] = useState('');
  const [pwNew, setPwNew] = useState('');
  const [pwConfirm, setPwConfirm] = useState('');

  const list = accounts ?? data.paymentAccounts;
  const bank = list.find((a) => a.type === 'BANK') ?? null;
  const momo = list.find((a) => a.type === 'E_WALLET') ?? null;
  const info = data.personalInfo;

  const saveBank = () => {
    const next = [...list];
    if (bank) {
      const idx = next.findIndex((a) => a.id === bank.id);
      next[idx] = { ...bank, ...bankForm } as ReferralPaymentAccount;
    } else {
      next.push({
        id: `pa-bank-${Date.now()}`,
        type: 'BANK',
        isDefault: list.length === 0,
        ...(bankForm as Omit<ReferralPaymentAccount, 'id' | 'type'>),
      });
    }
    setAccounts(next);
    setPage('main-info');
  };

  const saveMomo = () => {
    const next = [...list];
    if (momo) {
      const idx = next.findIndex((a) => a.id === momo.id);
      next[idx] = { ...momo, bankCode: 'MOMO', ...momoForm } as ReferralPaymentAccount;
    } else {
      next.push({
        id: `pa-momo-${Date.now()}`,
        type: 'E_WALLET',
        bankCode: 'MOMO',
        isDefault: list.length === 0,
        ...(momoForm as Omit<ReferralPaymentAccount, 'id' | 'type' | 'bankCode'>),
      });
    }
    setAccounts(next);
    setPage('main-info');
  };

  // ── Sub-pages: UpdateBankAccount / UpdateMoMoAccount port ───────────────────
  if (page === 'update-bank' || page === 'update-momo') {
    const isBank = page === 'update-bank';
    return (
      <div style={{ padding: 24, maxWidth: 1054, margin: '0 auto' }}>
        <div
          style={{
            ...verticalSpace(24),
            width: 920,
            maxWidth: '100%',
            padding: 36,
            borderRadius: 16,
            backgroundColor: colorsV2.white100,
          }}
        >
          <ModalHeaderChildPage
            text={isBank ? 'Tài khoản ngân hàng' : 'Tài khoản MoMo'}
            onBack={() => setPage('main-info')}
          />
          <div style={{ ...verticalSpace(32), paddingTop: 24 }}>
            {isBank ? (
              <DolSelect
                label="Chọn ngân hàng"
                options={FIXTURE_BANKS.map((b) => ({ value: b.code, label: `${b.shortName} - ${b.name}` }))}
                value={bankForm.bankCode ?? bank?.bankCode ?? FIXTURE_BANKS[0].code}
                onChange={(bankCode) => {
                  const meta = FIXTURE_BANKS.find((b) => b.code === bankCode);
                  setBankForm((prev) => ({
                    ...prev,
                    bankCode,
                    bankShortName: meta?.shortName,
                    bankName: meta?.name,
                  }));
                }}
              />
            ) : null}
            <DolField
              label="Tên chủ tài khoản"
              placeholder="Nhập tên chủ tài khoản"
              value={(isBank ? bankForm.accountName ?? bank?.accountName : momoForm.accountName ?? momo?.accountName) ?? ''}
              onChange={(e) =>
                isBank
                  ? setBankForm((prev) => ({ ...prev, accountName: e.target.value }))
                  : setMomoForm((prev) => ({ ...prev, accountName: e.target.value }))
              }
              data-testid="referral-profile-bank-name"
            />
            <DolField
              label={isBank ? 'Số tài khoản' : 'Số điện thoại'}
              placeholder={isBank ? 'Nhập số tài khoản' : 'Nhập số điện thoại MoMo'}
              value={(isBank ? bankForm.accountNumber ?? bank?.accountNumber : momoForm.accountNumber ?? momo?.accountNumber) ?? ''}
              onChange={(e) =>
                isBank
                  ? setBankForm((prev) => ({ ...prev, accountNumber: e.target.value }))
                  : setMomoForm((prev) => ({ ...prev, accountNumber: e.target.value }))
              }
              data-testid="referral-profile-account-number"
            />
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <DolButton variant="primary" text="Lưu lại" onClick={isBank ? saveBank : saveMomo} />
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ── Main: ProfileTabs port ──────────────────────────────────────────────────
  const MENU: {
    id: ProfileTab | 'log-out';
    label: string;
    icon: (p: { size?: number }) => React.JSX.Element;
  }[] = [
    { id: 'personal-info', label: 'Thông tin cá nhân', icon: IconInfoOutline },
    { id: 'change-password', label: 'Thay đổi mật khẩu', icon: IconShield },
    { id: 'payment-account', label: 'Tài khoản nhận tiền', icon: IconCashCoins },
  ];

  return (
    <div className="overview-page" style={{ padding: 24, maxWidth: 1054, margin: '0 auto' }}>
      <div style={{ ...verticalSpace(24), width: '100%' }}>
        <MainHeaderActions title="Thông tin tài khoản" />
        <div
          style={{
            display: 'flex',
            gap: 36,
            width: 920,
            maxWidth: '100%',
            padding: 36,
            borderRadius: 16,
            backgroundColor: colorsV2.white100,
          }}
        >
          {/* Menu trái — SidebarMenuItemClean1st port */}
          <nav style={{ ...verticalSpace(4), width: 232 }} aria-label="Menu thông tin tài khoản">
            {MENU.map((item) => {
              const Icon = item.icon;
              const selected = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  data-testid={`referral-profile-tab-${item.id}`}
                  onClick={() => setActiveTab(item.id as ProfileTab)}
                  style={{
                    ...flexGap(8),
                    alignItems: 'center',
                    border: 'none',
                    textAlign: 'left',
                    cursor: 'pointer',
                    padding: '12px 14px',
                    borderRadius: 8,
                    backgroundColor: selected ? colorsV2.primary10 : 'transparent',
                    color: selected ? colorsV2.primary100 : colorsV2.gray180,
                    fontWeight: selected ? 600 : 400,
                    fontSize: 14,
                    lineHeight: '20px',
                  }}
                >
                  <span style={{ display: 'flex' }}>
                    <Icon size={20} />
                  </span>
                  {item.label}
                </button>
              );
            })}
            <div style={{ height: 1, backgroundColor: colorsV2.gray20, margin: '12px 0' }} aria-hidden="true" />
            <button
              type="button"
              data-testid="referral-profile-tab-log-out"
              onClick={() => setLogoutOpen(true)}
              style={{
                ...flexGap(8),
                alignItems: 'center',
                border: 'none',
                textAlign: 'left',
                cursor: 'pointer',
                padding: '12px 14px',
                borderRadius: 8,
                backgroundColor: 'transparent',
                color: colorsV2.red100,
                fontSize: 14,
                lineHeight: '20px',
              }}
            >
              <span style={{ display: 'flex' }}>
                <IconLogout size={20} />
              </span>
              Đăng xuất
            </button>
          </nav>

          {/* Content phải */}
          <div style={{ flex: 1, minWidth: 0 }}>
            {activeTab === 'personal-info' && (
              <div style={verticalSpace(36)}>
                <div style={verticalSpace(16)}>
                  <InfoItem label="Họ và tên" value={info.name} />
                  <InfoItem label="Ngày sinh" value={info.dob} />
                  <InfoItem label="Giới tính" value={GENDER_CONTENT[info.gender ?? 'OTHER']} />
                  <InfoItem label="Nghề nghiệp" value={JOB_CONTENT[info.job ?? 'OTHER']} />
                  <InfoItem label="Mạng xã hội" value={info.socialUrl} />
                </div>
                <div style={{ height: 1, backgroundColor: colorsV2.gray20 }} aria-hidden="true" />
                <div style={verticalSpace(16)}>
                  {/* TODO(port): UpdatePhoneNumber / UpdateUserEmail (OTP flows) */}
                  <InfoItem label="Email" value={info.email} />
                  <InfoItem label="Số điện thoại" value={info.phone} />
                </div>
              </div>
            )}

            {activeTab === 'change-password' && (
              <div style={verticalSpace(24)}>
                {/* DIVERGENCE: form 1:1 doltech nhưng wakii session auth — target
                    hợp đồng tương lai POST /api/referral/v1/profile/password. */}
                <DolField
                  label="Mật khẩu hiện tại"
                  type="password"
                  placeholder="Nhập mật khẩu hiện tại"
                  value={pwCurrent}
                  onChange={(e) => setPwCurrent(e.target.value)}
                />
                <DolField
                  label="Mật khẩu mới"
                  type="password"
                  placeholder="Nhập mật khẩu mới"
                  value={pwNew}
                  onChange={(e) => setPwNew(e.target.value)}
                />
                <DolField
                  label="Nhập lại mật khẩu mới"
                  type="password"
                  placeholder="Nhập lại mật khẩu mới"
                  value={pwConfirm}
                  onChange={(e) => setPwConfirm(e.target.value)}
                />
                <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                  <DolButton
                variant="primary"
                    text="Cập nhật"
                    disabled={!pwCurrent || !pwNew || pwNew !== pwConfirm}
                    onClick={() => {
                      // TODO(contract): POST /api/referral/v1/profile/password
                      setPwCurrent('');
                      setPwNew('');
                      setPwConfirm('');
                    }}
                  />
                </div>
              </div>
            )}

            {activeTab === 'payment-account' && (
              <div style={verticalSpace(28)}>
                <PaymentMethodCard
                  account={bank}
                  type="BANK"
                  onEdit={() => {
                    setBankForm({});
                    setPage('update-bank');
                  }}
                />
                <PaymentMethodCard
                  account={momo}
                  type="E_WALLET"
                  onEdit={() => {
                    setMomoForm({});
                    setPage('update-momo');
                  }}
                />
                <p style={{ ...dolTextStyle('regular/12-16', 'gray120'), margin: 0 }}>
                  Hạn mức rút: tối đa {formatMoney(3_000_000)}đ/tháng / tài khoản.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ModalConfirmReferrerLogout port — confirm trước khi logout.
          DIVERGENCE (auth): doltech authManager.logout() của portal-auth email/
          password riêng; wakii dùng logoutSession() của session auth sẵn có. */}
      {logoutOpen && (
        <ModalOverlay onOverlayClick={() => setLogoutOpen(false)} width={480}>
          <div style={{ ...verticalSpace(16), alignItems: 'center', justifyItems: 'center', padding: '40px 32px 32px', textAlign: 'center' }}>
            <h3 style={{ ...dolTextStyle('semi-bold/24-32', 'textColorNeutralPrimary'), margin: 0 }}>
              Bạn có chắc muốn đăng xuất?
            </h3>
            <p style={{ ...dolTextStyle('regular/14-20', 'textColorNeutralSubtle'), margin: 0 }}>
              Hẹn gặp lại {info.name} nhé!
            </p>
            <div style={{ ...flexGap(12), justifyContent: 'center' }}>
              <DolButton variant="secondary" text="Hủy" onClick={() => setLogoutOpen(false)} />
              <DolButton
                variant="primary"
                text="Đăng xuất"
                data-testid="referral-profile-logout-confirm"
                onClick={async () => {
                  await dispatch(logoutSession());
                  setLogoutOpen(false);
                }}
              />
            </div>
          </div>
        </ModalOverlay>
      )}
    </div>
  );
}
