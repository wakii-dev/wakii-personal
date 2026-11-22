// RedemptionPage — trang "Quản lý tiền thưởng" (port RedemptionPage doltech:
// libs/modules referral-user/redemption/RedemptionPage.tsx):
//   MainHeaderText + action "Yêu cầu rút tiền" (→ ModalCashRequest port =
//   WithdrawModal) · StatisticCard pair (tổng số tiền đã nhận / số dư hiện tại
//   + pending split HOI-12) · ReferralTransactionManagementListing port =
//   TransactionTable + footer pagination.
// useWithdrawValidation doltech (GET /user/withdraw/validate — check CCCD)
// chưa port — TODO: mở modal trực tiếp, ghi chú contract ở referral-api.ts.
// SideDrawerTransactionDetail (chi tiết giao dịch) chưa port — TODO ở handler.
import { useState } from 'react';
import { useReferralRedemption } from './referral-api';
import {
  TableFooterPagination,
  TransactionTable,
} from '../../components/referral/CodeTable';
import { RewardBalance } from '../../components/referral/RewardBalance';
import { WithdrawModal } from '../../components/referral/WithdrawModal';
import { verticalSpace } from '../../components/referral/referral-tokens';
import { MainHeaderActions } from './OverviewPage';

export function RedemptionPage() {
  const { data, isPending } = useReferralRedemption();
  const [withdrawOpen, setWithdrawOpen] = useState(false);

  const handleWithdraw = () => {
    // TODO(contract): GET /api/referral/v1/redemption/withdraw-validation
    // (useWithdrawValidation doltech — chặn khi thiếu CCCD/IC). Fixture: cho qua.
    setWithdrawOpen(true);
  };

  return (
    <div className="redemption-page" style={{ padding: 24, maxWidth: 1102, margin: '0 auto' }}>
      <div style={{ ...verticalSpace(24), width: '100%', maxWidth: 1054, margin: '0 auto' }}>
        <MainHeaderActions
          title="Quản lý tiền thưởng"
          actions={[{ text: 'Yêu cầu rút tiền', type: 'primary', onClick: handleWithdraw }]}
        />

        <div style={{ ...verticalSpace(32), paddingBottom: 20 }}>
          <RewardBalance wallet={data.wallet} />
          <TransactionTable
            rows={data.transactions.content}
            loading={isPending}
            onViewDetail={(id) => {
              // TODO(port): SideDrawerTransactionDetail doltech — drawer chi tiết
              // giao dịch (confirm nhận tiền / khiếu nại). Tạm no-op.
              void id;
            }}
          />
          <TableFooterPagination
            totalElements={data.transactions.page.totalElements}
            totalPages={data.transactions.page.totalPages}
            extraInfo={`${data.transactions.page.totalElements} giao dịch`}
          />
        </div>
      </div>

      <WithdrawModal
        open={withdrawOpen}
        onCancel={() => setWithdrawOpen(false)}
        totalBalanceAmount={data.wallet.totalBalanceAmount}
      />
    </div>
  );
}
