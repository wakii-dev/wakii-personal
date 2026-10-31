// WithdrawModal — port ModalCashRequest doltech: state machine 5 page nội bộ
//   input-money → select-bank-account ↔ input-bank / input-momo → success
// (mirror switch(page) của ModalCashRequest.tsx).
//   - input-money        (InputMoney): GiftCardSimple1 "số dư hiện tại" +
//                         SoTienCanRutInput + HinhThucNhanTien (MoMo↔bank links)
//   - select-bank-account (ChangeBankAccount): 2 thẻ BANK / E_WALLET — chọn tài
//                         khoản nhận tiền, edit hoặc "Thêm ..." (ButtonAddNewPayment)
//   - input-bank         (InputBankAccount + BankFormGroup): Chọn ngân hàng +
//                         Tên chủ tài khoản + Số tài khoản
//   - input-momo         (InputMoMoAccount + MoMoFormGroup): Tên chủ tài khoản +
//                         Số điện thoại (bankCode 'MOMO')
//   - success            (ModalAlertReferralGeneral): "Đã gửi yêu cầu rút tiền"
// CONTRACT (service chưa có — fixture-local, xem referral-api.ts header):
//   POST /api/referral/v1/redemption/withdraws {requestedAmount, paymentAccountId}
//   POST /api/referral/v1/profile/payment-accounts | PUT .../payment-accounts/:id
import { useState } from 'react';
import {
  formatMoney,
  useReferralProfile,
  useReferralRedemption,
  type ReferralPaymentAccount,
} from '../../pages/referral/referral-api';
import { colorsV2, dolTextStyle, flexGap, verticalSpace } from './referral-tokens';
import {
  DolButton,
  DolField,
  DolSelect,
  DolTextLink,
  ModalFooterButtons,
  ModalHeaderChildPage,
  ModalHeaderSimple,
  ModalOverlay,
} from './referral-ui';
import {
  IconBank,
  IconCardCheck,
  IconMomo,
  IconMailSent,
  IconPenEdit,
  IconWallet,
} from './referral-icons';
import { FIXTURE_BANKS } from '../../pages/referral/referral-fixtures';

type WithdrawPage = 'input-money' | 'select-bank-account' | 'input-bank' | 'input-momo' | 'success';

/** getBankAccountByPriority doltech — default → BANK → E_WALLET. */
function pickAccountByPriority(list: ReferralPaymentAccount[]): ReferralPaymentAccount | null {
  let selected: ReferralPaymentAccount | null = null;
  list.forEach((item) => {
    if (selected?.isDefault) return;
    if (item.isDefault) selected = item;
    else if (item.type === 'BANK' && !selected) selected = item;
    else if (item.type === 'E_WALLET' && !selected) selected = item;
  });
  return selected;
}

/** GiftCardSimple1 port — thẻ số dư (icon wallet green, label uppercase). */
function BalanceGiftCard({ amount }: { amount?: number }) {
  return (
    <div
      data-testid="referral-withdraw-balance-card"
      style={{
        display: 'grid',
        gridTemplateColumns: 'auto minmax(0, 1fr)',
        alignItems: 'center',
        columnGap: 20,
        padding: 20,
        borderRadius: 20,
        backgroundColor: colorsV2.white100,
        border: `1px solid ${colorsV2.gray20}`,
      }}
    >
      <div
        aria-hidden="true"
        style={{
          width: 68,
          minWidth: 68,
          height: 68,
          borderRadius: 16,
          backgroundColor: colorsV2.green10,
          color: colorsV2.iconColorSuccessPrimary,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <IconWallet size={32} />
      </div>
      <div style={verticalSpace(8)}>
        <div
          style={{
            ...dolTextStyle('semi-bold/14-20', 'textColorNeutralSecondary'),
            textTransform: 'uppercase',
          }}
        >
          số dư hiện tại
        </div>
        <div style={dolTextStyle('semi-bold/24-32', 'textColorNeutralSecondary')}>
          <span style={{ color: colorsV2.textColorNeutralPrimary, fontWeight: 700 }}>
            {formatMoney(amount)}
          </span>{' '}
          đồng
        </div>
      </div>
    </div>
  );
}

/** HinhThucNhanTien port — khối "hình thức nhận tiền" (links MoMo↔bank). */
function PaymentMethodSection({
  account,
  onChangeAccountReceiveMoney,
  onUpdateBank,
  onUpdateMoMo,
}: {
  account?: ReferralPaymentAccount | null;
  onChangeAccountReceiveMoney?: () => void;
  onUpdateBank?: () => void;
  onUpdateMoMo?: () => void;
}) {
  return (
    <div style={verticalSpace(12)} data-testid="referral-withdraw-payment-method">
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          borderBottom: `1px solid ${colorsV2.gray20}`,
          paddingBottom: 12,
        }}
      >
        <span
          style={{
            ...dolTextStyle('semi-bold/14-20', 'gray180'),
            textTransform: 'uppercase',
          }}
        >
          {account ? 'chuyển khoản ngân hàng' : 'hình thức nhận tiền'}
        </span>
        {account ? (
          <DolTextLink
            text="Đổi hình thức"
            iconRight={<IconCardCheck size={16} />}
            onClick={onChangeAccountReceiveMoney}
          />
        ) : (
          <div style={{ ...flexGap(12), alignItems: 'center' }}>
            <DolTextLink
              text="Thêm ngân hàng"
              iconRight={<IconBank size={16} />}
              onClick={onUpdateBank}
            />
            <DolTextLink
              text="Thêm MoMo"
              iconRight={<IconMomo size={16} />}
              onClick={onUpdateMoMo}
            />
          </div>
        )}
      </div>
      {account ? (
        <div style={verticalSpace(8)}>
          <div style={dolTextStyle('medium/14-20', 'gray180')}>
            {account.type === 'E_WALLET' ? 'MoMo' : `${account.bankShortName} - ${account.bankName}`}
          </div>
          <div style={dolTextStyle('medium/14-20', 'gray180')}>{account.accountNumber}</div>
          <div style={{ ...dolTextStyle('medium/14-20', 'gray180'), textTransform: 'uppercase' }}>
            {account.accountName}
          </div>
        </div>
      ) : (
        <div style={dolTextStyle('medium/14-20', 'gray100')}>
          Chưa có hình thức nào. Vui lòng thêm hình thức nhận tiền.
        </div>
      )}
    </div>
  );
}

/** CardCashRequestPaymentDetail port — thẻ tài khoản (chọn / edit). */
function PaymentAccountCard({
  account,
  selected,
  onSelect,
  onEdit,
}: {
  account: ReferralPaymentAccount;
  selected: boolean;
  onSelect: () => void;
  onEdit: () => void;
}) {
  const isMomo = account.type === 'E_WALLET';
  return (
    <div
      data-testid={`referral-withdraw-account-${isMomo ? 'momo' : 'bank'}`}
      onClick={onSelect}
      style={{
        display: 'grid',
        gridTemplateColumns: 'auto minmax(0, 1fr) auto auto',
        alignItems: 'center',
        columnGap: 12,
        padding: '16px 20px',
        borderRadius: 12,
        border: `1px solid ${selected ? colorsV2.primary100 : colorsV2.gray20}`,
        backgroundColor: selected ? colorsV2.primary5 : colorsV2.white100,
        cursor: 'pointer',
      }}
    >
      <span
        aria-hidden="true"
        style={{
          width: 16,
          height: 16,
          borderRadius: '50%',
          border: `1px solid ${selected ? colorsV2.primary100 : colorsV2.gray60}`,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {selected && (
          <span style={{ width: 8, height: 8, borderRadius: '50%', backgroundColor: colorsV2.primary100 }} />
        )}
      </span>
      <span style={{ display: 'flex', color: colorsV2.gray120 }}>{isMomo ? <IconMomo size={20} /> : <IconBank size={20} />}</span>
      <span style={{ minWidth: 0 }}>
        <span style={{ display: 'block', ...dolTextStyle('medium/14-20', 'gray180') }}>
          {isMomo ? 'MoMo' : `${account.bankShortName} - ${account.bankName}`}
        </span>
        <span style={{ display: 'block', ...dolTextStyle('regular/12-20', 'textColorNeutralSecondary') }}>
          {account.accountNumber} · {account.accountName}
        </span>
      </span>
      <button
        type="button"
        aria-label="Chỉnh sửa"
        onClick={(e) => {
          e.stopPropagation();
          onEdit();
        }}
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

/** ButtonAddNewPayment port — thẻ đứt nét "Thêm thông tin ...". */
function AddNewPaymentButton({
  text,
  icon,
  onSelect,
}: {
  text: string;
  icon: React.ReactNode;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      data-testid={`referral-withdraw-add-${text.includes('MoMo') ? 'momo' : 'bank'}`}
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
        color: colorsV2.gray180,
        ...dolTextStyle('medium/14-20', 'gray180'),
      }}
    >
      <span style={{ display: 'flex', color: colorsV2.gray100 }}>{icon}</span>
      {text}
    </button>
  );
}

export interface WithdrawModalProps {
  open?: boolean;
  onCancel?: () => void;
  /** Hoàn tất tạo yêu cầu rút (RedemptionPage refetch + đóng). */
  onWithdrawCreated?: () => void;
  /** Ghi đè danh sách tài khoản (test / live từ page). */
  accounts?: ReferralPaymentAccount[];
  /** Callback cập nhật tài khoản fixture-local khi thêm/sửa. */
  onUpdateAccounts?: (accounts: ReferralPaymentAccount[]) => void;
  /** Ghi đè số dư (mặc định từ useReferralRedemption). */
  totalBalanceAmount?: number;
}

export function WithdrawModal({
  open = true,
  onCancel,
  onWithdrawCreated,
  accounts: accountsProp,
  onUpdateAccounts,
  totalBalanceAmount,
}: WithdrawModalProps) {
  const [page, setPage] = useState<WithdrawPage>('input-money');
  const [requestAmount, setRequestAmount] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [selectedAccountId, setSelectedAccountId] = useState<string | null>(null);
  const [localAccounts, setLocalAccounts] = useState<ReferralPaymentAccount[] | null>(null);
  const [bankForm, setBankForm] = useState<Partial<ReferralPaymentAccount>>({});
  const [momoForm, setMomoForm] = useState<Partial<ReferralPaymentAccount>>({});

  const { data: profileData } = useReferralProfile();
  const { data: redemptionData } = useReferralRedemption();

  const accounts = accountsProp ?? localAccounts ?? profileData.paymentAccounts;
  const bank = accounts.find((a) => a.type === 'BANK') ?? null;
  const momo = accounts.find((a) => a.type === 'E_WALLET') ?? null;

  // selectedBankAccount doltech — init theo priority khi có danh sách.
  if (selectedAccountId === null) {
    const picked = pickAccountByPriority(accounts);
    if (picked) {
      setSelectedAccountId(picked.id);
    }
  }
  const selectedAccount =
    accounts.find((a) => a.id === selectedAccountId) ?? pickAccountByPriority(accounts);

  if (!open) return null;

  const persistAccounts = (next: ReferralPaymentAccount[]) => {
    setLocalAccounts(next);
    onUpdateAccounts?.(next);
  };

  const saveBankAccount = () => {
    // TODO(contract): POST/PUT /api/referral/v1/profile/payment-accounts
    const next = [...accounts];
    if (bank) {
      const idx = next.findIndex((a) => a.id === bank.id);
      next[idx] = { ...bank, ...bankForm } as ReferralPaymentAccount;
      persistAccounts(next);
    } else {
      const created: ReferralPaymentAccount = {
        id: `pa-bank-${Date.now()}`,
        type: 'BANK',
        isDefault: false,
        ...(bankForm as Omit<ReferralPaymentAccount, 'id' | 'type'>),
      };
      persistAccounts([...next, created]);
      setSelectedAccountId(created.id);
    }
    setPage(bank ? 'select-bank-account' : 'input-money');
  };

  const saveMomoAccount = () => {
    const next = [...accounts];
    if (momo) {
      const idx = next.findIndex((a) => a.id === momo.id);
      next[idx] = { ...momo, bankCode: 'MOMO', ...momoForm } as ReferralPaymentAccount;
      persistAccounts(next);
    } else {
      const created: ReferralPaymentAccount = {
        id: `pa-momo-${Date.now()}`,
        type: 'E_WALLET',
        bankCode: 'MOMO',
        isDefault: false,
        ...(momoForm as Omit<ReferralPaymentAccount, 'id' | 'type' | 'bankCode'>),
      };
      persistAccounts([...next, created]);
      setSelectedAccountId(created.id);
    }
    setPage(momo ? 'select-bank-account' : 'input-money');
  };

  const submitWithdraw = async () => {
    setSubmitting(true);
    // TODO(contract): POST /api/referral/v1/redemption/withdraws
    //   {requestedAmount: Number(requestAmount), paymentAccountId: selectedAccount?.id}
    setSubmitting(false);
    setPage('success');
    onWithdrawCreated?.();
  };

  switch (page) {
    case 'select-bank-account':
      return (
        <ModalOverlay onOverlayClick={onCancel}>
          <ModalHeaderChildPage
            text="Đổi hình thức nhận tiền"
            onBack={() => setPage('input-money')}
          />
          <div style={{ ...verticalSpace(20), padding: '24px 32px' }}>
            {bank ? (
              <PaymentAccountCard
                account={bank}
                selected={selectedAccount?.type === 'BANK'}
                onSelect={() => setSelectedAccountId(bank.id)}
                onEdit={() => {
                  setBankForm(bank);
                  setPage('input-bank');
                }}
              />
            ) : (
              <AddNewPaymentButton
                text="Thêm thông tin ngân hàng"
                icon={<IconBank size={20} />}
                onSelect={() => setPage('input-bank')}
              />
            )}
            {momo ? (
              <PaymentAccountCard
                account={momo}
                selected={selectedAccount?.type === 'E_WALLET'}
                onSelect={() => setSelectedAccountId(momo.id)}
                onEdit={() => {
                  setMomoForm(momo);
                  setPage('input-momo');
                }}
              />
            ) : (
              <AddNewPaymentButton
                text="Thêm thông tin MoMo"
                icon={<IconMomo size={20} />}
                onSelect={() => setPage('input-momo')}
              />
            )}
          </div>
        </ModalOverlay>
      );

    case 'input-money':
      return (
        <ModalOverlay onOverlayClick={onCancel}>
          <ModalHeaderSimple text="Yêu cầu rút tiền" onClose={onCancel} />
          <div style={{ ...verticalSpace(32), padding: '24px 32px' }}>
            <BalanceGiftCard amount={totalBalanceAmount ?? redemptionData.wallet.totalBalanceAmount} />
            <div>
              <DolField
                label="Số tiền cần rút"
                hint="Tối đa 3.000.000đ/tháng"
                placeholder="Nhập số tiền"
                inputMode="numeric"
                value={requestAmount}
                onChange={(e) => setRequestAmount(e.target.value.replace(/[^0-9]/g, ''))}
                data-testid="referral-withdraw-amount"
              />
            </div>
            <PaymentMethodSection
              account={selectedAccount}
              onChangeAccountReceiveMoney={() => setPage('select-bank-account')}
              onUpdateBank={() => setPage('input-bank')}
              onUpdateMoMo={() => setPage('input-momo')}
            />
          </div>
          <ModalFooterButtons
            okDisabled={!selectedAccount || !requestAmount}
            okLoading={submitting}
            onCancel={onCancel}
            onOk={submitWithdraw}
          />
        </ModalOverlay>
      );

    case 'input-bank': {
      const bankCode = bankForm.bankCode ?? bank?.bankCode;
      const bankAccountName = bankForm.accountName ?? bank?.accountName;
      const bankAccountNumber = bankForm.accountNumber ?? bank?.accountNumber;
      return (
        <ModalOverlay onOverlayClick={onCancel}>
          <ModalHeaderChildPage
            text={bank ? 'Chỉnh sửa tài khoản ngân hàng' : 'Thêm tài khoản ngân hàng'}
            onBack={() => setPage(bank ? 'select-bank-account' : 'input-money')}
          />
          <div style={{ ...verticalSpace(32), padding: '24px 32px' }}>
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
            <DolField
              label="Tên chủ tài khoản"
              placeholder="Nhập tên chủ tài khoản"
              value={bankForm.accountName ?? bank?.accountName ?? ''}
              onChange={(e) => setBankForm((prev) => ({ ...prev, accountName: e.target.value }))}
              data-testid="referral-bank-account-name"
            />
            <DolField
              label="Số tài khoản"
              placeholder="Nhập số tài khoản"
              value={bankForm.accountNumber ?? bank?.accountNumber ?? ''}
              onChange={(e) => setBankForm((prev) => ({ ...prev, accountNumber: e.target.value }))}
              data-testid="referral-bank-account-number"
            />
          </div>
          <ModalFooterButtons
            okText="Lưu lại"
            okDisabled={!(bankCode && bankAccountName && bankAccountNumber)}
            onCancel={onCancel}
            onOk={saveBankAccount}
          />
        </ModalOverlay>
      );
    }

    case 'input-momo': {
      const momoAccountName = momoForm.accountName ?? momo?.accountName;
      const momoAccountNumber = momoForm.accountNumber ?? momo?.accountNumber;
      return (
        <ModalOverlay onOverlayClick={onCancel}>
          <ModalHeaderChildPage
            text={momo ? 'Chỉnh sửa tài khoản MoMo' : 'Thêm tài khoản MoMo'}
            onBack={() => setPage(momo ? 'select-bank-account' : 'input-money')}
          />
          <div style={{ ...verticalSpace(32), padding: '24px 32px' }}>
            <DolField
              label="Tên chủ tài khoản"
              placeholder="Nhập tên chủ tài khoản"
              value={momoForm.accountName ?? momo?.accountName ?? ''}
              onChange={(e) => setMomoForm((prev) => ({ ...prev, accountName: e.target.value }))}
              data-testid="referral-momo-account-name"
            />
            <DolField
              label="Số điện thoại"
              placeholder="Nhập số điện thoại MoMo"
              value={momoForm.accountNumber ?? momo?.accountNumber ?? ''}
              onChange={(e) => setMomoForm((prev) => ({ ...prev, accountNumber: e.target.value }))}
              data-testid="referral-momo-account-number"
            />
          </div>
          <ModalFooterButtons
            okText="Lưu lại"
            okDisabled={!(momoAccountName && momoAccountNumber)}
            onCancel={onCancel}
            onOk={saveMomoAccount}
          />
        </ModalOverlay>
      );
    }

    case 'success':
      return (
        <ModalOverlay onOverlayClick={onCancel}>
          <div
            style={{
              ...verticalSpace(16),
              alignItems: 'center',
              justifyItems: 'center',
              padding: '40px 32px 32px',
              textAlign: 'center',
            }}
          >
            <span
              aria-hidden="true"
              style={{
                width: 64,
                height: 64,
                borderRadius: '50%',
                backgroundColor: colorsV2.primary10,
                color: colorsV2.primary100,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <IconMailSent size={32} />
            </span>
            <h3 style={{ ...dolTextStyle('semi-bold/24-32', 'textColorNeutralPrimary'), margin: 0 }}>
              Đã gửi yêu cầu rút tiền
            </h3>
            <p style={{ ...dolTextStyle('regular/14-20', 'textColorNeutralSubtle'), margin: 0, maxWidth: 400 }}>
              Yêu cầu rút tiền{' '}
              <b style={{ color: colorsV2.textColorNeutralPrimary }}>{formatMoney(Number(requestAmount))}đ</b>{' '}
              của bạn đã được gửi đi. Chúng tôi sẽ xử lý yêu cầu trong thời gian sớm nhất.
            </p>
            <div style={{ ...flexGap(12), justifyContent: 'center' }}>
              <DolButton
                variant="primary"
                text="OK"
                onClick={onCancel}
                data-testid="referral-withdraw-success-ok"
              />
              <DolButton
                variant="secondary"
                text="Xem chi tiết"
                onClick={onCancel}
              />
            </div>
          </div>
        </ModalOverlay>
      );

    default:
      return null;
  }
}
