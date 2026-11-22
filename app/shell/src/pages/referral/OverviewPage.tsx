// OverviewPage — trang "Tổng quan Referral" (port OverviewPage doltech:
// libs/modules referral-user/overview/OverviewPage.tsx):
//   MainHeaderText title + 2 action (Tạo mã chung secondary — hidden khi
//   !canCreateGeneralCode, Tạo mã giới thiệu primary) · Banner chương trình
//   (type từ ProgramTypeEnum) · StatisticCard pair (Giới thiệu thành công /
//   Tiền gần đủ điều kiện) · tab Mã cá nhân/Mã chung (chỉ khi
//   canCreateGeneralCode) · listing CodeTable + footer pagination.
// SideDrawerPersonalCodeDetails (drawer chi tiết) + UserGeneralCodeMainContent
// (tab Mã chung) chưa port — TODO ở handler, nút xem chỉ log id.
import { useMemo, useState } from 'react';
import { formatDateVi, formatMoney, useReferralOverview } from './referral-api';
import {
  CodeTable,
  TableFooterPagination,
} from '../../components/referral/CodeTable';
import { StatisticCard } from '../../components/referral/RewardBalance';
import { CreateCodeModal } from '../../components/referral/CreateCodeModal';
import { DolButton, DolTextLink } from '../../components/referral/referral-ui';
import { colorsV2, dolTextStyle, flexGap, verticalSpace } from '../../components/referral/referral-tokens';
import {
  IconDiscountPercent,
  IconPeopleGroup,
  IconTimeCoins,
} from '../../components/referral/referral-icons';
import type { ReferralRedemptionRow } from './referral-api';

/** Banner port — type general/private/empty + discount/reward + kỳ hạn. */
function ProgramBanner({
  programType,
  discountAmount,
  rewardAmount,
  eligibleDay,
  fromDate,
  toDate,
}: {
  programType: 'general-program' | 'private-program' | 'empty';
  discountAmount?: number;
  rewardAmount?: number;
  eligibleDay?: number;
  fromDate?: string;
  toDate?: string;
}) {
  return (
    <div
      data-testid="referral-program-banner"
      style={{
        position: 'relative',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '16px 20px',
        borderRadius: 12,
        border: `1px solid ${colorsV2.primary40}`,
        backgroundColor: colorsV2.primary5,
        overflow: 'hidden',
      }}
    >
      <div style={verticalSpace(4)}>
        {programType === 'private-program' && (
          <div style={{ ...dolTextStyle('semi-bold/14-20', 'textColorNeutralPrimary'), textTransform: 'uppercase' }}>
            CHƯƠNG TRÌNH ĐẶC BIỆT DÀNH RIÊNG CHO BẠN 🎉
          </div>
        )}
        {programType === 'empty' ? (
          <p style={{ ...dolTextStyle('regular/14-20', 'textColorNeutralPrimary'), margin: 0 }}>
            Hiện tại chưa có chương trình giới thiệu nào đang diễn ra. Bạn vui lòng chờ chương trình mới nhé!
          </p>
        ) : (
          <>
            <p style={{ ...dolTextStyle('regular/14-20', 'textColorNeutralPrimary'), margin: 0 }}>
              Giảm{' '}
              <b>{formatMoney(discountAmount)}đ cho người được giới thiệu</b> khi đăng ký khóa học đầu
              tiên tại DOL.
              <br />
              Phần thưởng{' '}
              <b>{formatMoney(rewardAmount)}đ cho người giới thiệu</b> sẽ được nhận sau {eligibleDay}{' '}
              ngày kể từ buổi học đầu tiên của người được giới thiệu.
            </p>
            <div style={{ ...flexGap(4), alignItems: 'center' }}>
              <span style={{ color: colorsV2.gray120, display: 'flex' }}>
                <IconDiscountPercent size={14} />
              </span>
              <span style={dolTextStyle('regular/14-20', 'textColorNeutralSecondary')}>
                Từ {formatDateVi(fromDate)} đến {formatDateVi(toDate)}
              </span>
            </div>
          </>
        )}
      </div>
      <span
        aria-hidden="true"
        style={{
          position: 'absolute',
          right: -8,
          bottom: -22,
          transform: 'rotate(-12deg)',
          color: colorsV2.primary100,
          opacity: 0.3,
        }}
      >
        <IconDiscountPercent size={96} />
      </span>
    </div>
  );
}

/** MainHeaderText port — title bold/32-40 trái + actions phải. */
export function MainHeaderActions({
  title,
  actions,
}: {
  title: string;
  actions?: { text: string; type?: 'primary' | 'secondary'; onClick?: () => void; loading?: boolean }[];
}) {
  return (
    <div
      style={{
        ...flexGap(12),
        alignItems: 'center',
        justifyContent: 'space-between',
      }}
    >
      <h2 style={{ ...dolTextStyle('bold/32-40', 'textColorNeutralPrimary'), margin: 0 }}>{title}</h2>
      {Boolean(actions?.length) && (
        <div style={{ ...flexGap(12), alignItems: 'center' }}>
          {actions?.map((a) => (
            <DolButton key={a.text} variant={a.type ?? 'primary'} text={a.text} onClick={a.onClick} loading={a.loading} />
          ))}
        </div>
      )}
    </div>
  );
}

export function OverviewPage() {
  const { data, isPending } = useReferralOverview();
  const [rows, setRows] = useState<ReferralRedemptionRow[] | null>(null);
  const [createOpen, setCreateOpen] = useState(false);

  const { generalInfo, program, redemptions } = data;
  const listingRows = rows ?? redemptions.content;

  const programType = useMemo(() => {
    switch (program?.type) {
      case 'PUBLIC':
        return 'general-program' as const;
      case 'SPECIAL_GROUP':
        return 'private-program' as const;
      default:
        return 'empty' as const;
    }
  }, [program?.type]);

  const handleCreateCode = () => setCreateOpen(true);
  const handleCreateGeneralCode = () => {
    // TODO(contract/port): ModalCreateReferralGeneral + UserGeneralCodeMainContent
    // (tab "Mã chung") — chỉ khi canCreateGeneralCode; fixture mặc định false.
    setCreateOpen(true);
  };

  return (
    <div className="overview-page" style={{ padding: 24, maxWidth: 1102, margin: '0 auto' }}>
      <div style={{ ...verticalSpace(24), width: '100%', maxWidth: 1054, margin: '0 auto' }}>
        <MainHeaderActions
          title="Tổng quan Referral"
          actions={[
            ...(generalInfo.canCreateGeneralCode
              ? [{ text: 'Tạo mã chung', type: 'secondary' as const, onClick: handleCreateGeneralCode }]
              : []),
            { text: 'Tạo mã giới thiệu', type: 'primary' as const, onClick: handleCreateCode },
          ]}
        />

        <ProgramBanner
          programType={programType}
          discountAmount={program?.program?.discountAmount}
          rewardAmount={program?.program?.rewardAmount}
          eligibleDay={program?.program?.eligibleDay}
          fromDate={program?.program?.period?.from}
          toDate={program?.program?.period?.to}
        />

        <div style={{ ...verticalSpace(16), paddingBottom: 20 }}>
          <div
            style={{
              display: 'grid',
              gridAutoFlow: 'column',
              gridAutoColumns: 'minmax(0, 1fr)',
              columnGap: 20,
              alignItems: 'center',
            }}
          >
            <StatisticCard
              type="referral"
              amountType="number"
              amount={generalInfo.totalReferralCompleted}
              label="Giới thiệu thành công"
              unit="người"
              icon={<IconPeopleGroup size={32} />}
            />
            <StatisticCard
              type="waiting"
              amountType="money"
              amount={generalInfo.totalAlmostEligibleAmount}
              label="Tiền gần đủ điều kiện"
              unit="đồng"
              icon={<IconTimeCoins size={32} />}
            />
          </div>

          <CodeTable
            rows={listingRows}
            loading={isPending}
            empty={!generalInfo.haveReferral}
            emptyMessage="Bạn chưa giới thiệu ai. Hãy bắt đầu giới thiệu người đầu tiên nhé!"
            emptyAction={
              <DolTextLink text="Tạo mã giới thiệu" onClick={handleCreateCode} />
            }
            onViewDetail={(id) => {
              // TODO(port): SideDrawerPersonalCodeDetails doltech — drawer chi tiết
              // redemption (history + complaint flow). Tạm no-op, nút vẫn render 1:1.
              void id;
            }}
          />
          <TableFooterPagination
            totalElements={redemptions.page.totalElements}
            totalPages={redemptions.page.totalPages}
            extraInfo={`${redemptions.page.totalElements} người`}
          />
        </div>
      </div>

      <CreateCodeModal
        open={createOpen}
        program={program}
        onCancel={() => setCreateOpen(false)}
        onCreated={(codeId) => {
          // fixture-local: append dòng mới (live: react-query invalidate khi svc có)
          setRows([
            {
              id: `red-new-${codeId}`,
              referredUser: { name: undefined, phone: null },
              codeId,
              status: 'CREATED',
              createdAt: new Date().toISOString().slice(0, 10),
              amount: program?.program?.rewardAmount,
              amountStatus: 'NOT_ELIGIBLE',
            },
            ...listingRows,
          ]);
        }}
      />
    </div>
  );
}
