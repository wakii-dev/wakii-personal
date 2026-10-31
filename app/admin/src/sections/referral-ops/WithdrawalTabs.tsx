// Withdrawal area ('Yêu cầu rút tiền') — port 1:1 doltech withdrawal-request
// listings (ReferralWithdrawalRequest{Pending,Transferred,Complaint,
// PaymentAccountInvalid,Completed,All}Listing) + useReferralWithdrawalRequestListingTable
// Columns: người dùng · số tiền · hình thức · ngày yêu cầu · ngày chuyển tiền ·
// khiếu nại · ngày xác nhận · xác nhận đã nhận tiền · trạng thái (type 'all') · View.
// Modals port useWithdrawalRequestModal (ModalCashRequest → Xác nhận chuyển tiền /
// Sai tài khoản; ModalCashViewDetail → Xác nhận đã nhận tiền / khiếu nại đúng-sai) —
// confirm modal + cập nhật state mock cục bộ (status machine 5 trạng thái).
import { useMemo, useState } from 'react';
import { Modal, Select, type TableColumn } from '@wakii/ui-kit';
import { colorsV2 } from '@wakii/fe-shared/dol-theme';
import {
  BANK_ACCOUNT_TYPE_DISPLAY_LONG_TEXT,
  BANK_ACCOUNT_TYPE_DISPLAY_TEXT,
  JOB_CONTENT,
  REFERRER_USER_TYPE_DISPLAY_TEXT,
  TRANSACTION_STATUS_DISPLAY_TEXT,
  TRANSACTION_STATUS_FILTER_OPTIONS,
  formatThousand,
  type JobType,
  type ReferrerUserType,
  type TransactionStatus,
} from '../../data/referral-ops-constants.js';
import { WITHDRAWAL_REQUESTS, type ReferralWithdrawalRequest } from '../../data/referral-ops-withdrawal.js';
import { ViewLink } from '../assignment/cells.js';
import { StandardTable, useMockLatency } from '../assignment/StandardTable.js';
import { formatDateTime2, formatDateTime6 } from '../assignment/utils.js';
import { CellWithdrawalStatus, InfoItem, REFERRAL_CELLS_CSS, SectionTitle } from './cells.js';
import { SubTabBar, SUB_TABS_CSS, type ReferralSubTab } from './sub-tabs.js';

interface WithdrawalSubTab extends ReferralSubTab {
  /** Status lọc của tab (trừ 'Tất cả yêu cầu'). */
  status?: TransactionStatus;
}

export const WITHDRAWAL_SUB_TABS: ReadonlyArray<WithdrawalSubTab> = [
  { label: 'Chờ xử lý', menuId: 'withdrawal_request_pending', status: 'PENDING' },
  { label: 'Đã chuyển tiền', menuId: 'withdrawal_request_transferred', status: 'TRANSFERRED' },
  { label: 'Khiếu nại', menuId: 'withdrawal_request_complaint', status: 'REQUEST_COMPLAINT' },
  {
    label: 'Sai tài khoản',
    menuId: 'withdrawal_request_payment_account_invalid',
    status: 'PAYMENT_ACCOUNT_INVALID',
  },
  { label: 'Đã hoàn thành', menuId: 'withdrawal_request_completed', status: 'COMPLETED' },
  { label: 'Tất cả yêu cầu', menuId: 'withdrawal_request_all' },
];

export type WithdrawalSubKey = (typeof WITHDRAWAL_SUB_TABS)[number]['menuId'];

const ADMIN_NAME = 'Admin Referral';

type CashAction =
  | { kind: 'transferred'; record: ReferralWithdrawalRequest }
  | { kind: 'account-invalid'; record: ReferralWithdrawalRequest }
  | { kind: 'received-completed'; record: ReferralWithdrawalRequest }
  | { kind: 'complaint-correct'; record: ReferralWithdrawalRequest }
  | { kind: 'complaint-incorrect'; record: ReferralWithdrawalRequest };

function patchStatus(
  record: ReferralWithdrawalRequest,
  status: TransactionStatus,
  extra?: Partial<ReferralWithdrawalRequest>,
): ReferralWithdrawalRequest {
  const now = new Date().toISOString();
  const historyText = TRANSACTION_STATUS_DISPLAY_TEXT[status];
  return {
    ...record,
    ...extra,
    status,
    statusAt: now,
    histories: [
      ...record.histories,
      { status, displayText: historyText, actionAt: now, byUser: ADMIN_NAME },
    ],
  };
}

/** Info groups ModalCashRequest — 'thông tin người dùng' + 'chi tiết yêu cầu'. */
function CashRequestInfoGroups({ record }: { record: ReferralWithdrawalRequest }) {
  return (
    <>
      <div className="rfo-modal-block">
        <SectionTitle text="thông tin người dùng" />
        <InfoItem label="Họ tên" content={record.referrerUser.name} />
        <InfoItem label="Số điện thoại" content={record.referrerUser.phone} />
        <InfoItem label="Email" content={record.referrerUser.email} />
        <InfoItem
          label="Đối tượng"
          content={REFERRER_USER_TYPE_DISPLAY_TEXT[record.referrerUser.job as ReferrerUserType] ?? JOB_CONTENT[record.referrerUser.job as JobType]}
        />
      </div>
      <div className="rfo-modal-block">
        <SectionTitle text="chi tiết yêu cầu" />
        <InfoItem label="Ngày yêu cầu" content={formatDateTime6(record.createdAt)} />
        <InfoItem
          label="Hình thức"
          content={BANK_ACCOUNT_TYPE_DISPLAY_LONG_TEXT[record.paymentAccount.type]}
        />
        {record.paymentAccount.type === 'BANK' && (
          <>
            <InfoItem label="Ngân hàng" content={record.paymentAccount.bankName} />
            <InfoItem label="Chủ tài khoản" content={record.paymentAccount.accountName} />
            <InfoItem label="Số tài khoản" content={record.paymentAccount.accountNumber} />
          </>
        )}
        {record.paymentAccount.type === 'E_WALLET' && (
          <>
            <InfoItem label="Chủ tài khoản" content={record.paymentAccount.accountName} />
            <InfoItem label="Số điện thoại" content={record.paymentAccount.accountNumber} />
          </>
        )}
        <InfoItem label="Số tiền" content={`${formatThousand(record.requestAmount)}đ`} />
      </div>
    </>
  );
}

export function WithdrawalArea({
  activeKey,
  onSubChange,
}: {
  activeKey: WithdrawalSubKey;
  onSubChange: (key: WithdrawalSubKey) => void;
}) {
  const [requests, setRequests] = useState<ReferralWithdrawalRequest[]>(WITHDRAWAL_REQUESTS);
  const [cashRequest, setCashRequest] = useState<ReferralWithdrawalRequest | null>(null);
  const [viewDetail, setViewDetail] = useState<ReferralWithdrawalRequest | null>(null);
  const [cashAction, setCashAction] = useState<CashAction | null>(null);
  const [statusFilter, setStatusFilter] = useState('');
  const loading = useMockLatency([activeKey, statusFilter]);

  const activeTab = (WITHDRAWAL_SUB_TABS.find((t) => t.menuId === activeKey) ?? WITHDRAWAL_SUB_TABS[0]).menuId as WithdrawalSubKey;
  const isAll = activeTab === 'withdrawal_request_all';
  const statusOfTab = WITHDRAWAL_SUB_TABS.find((t) => t.menuId === activeTab)?.status;

  const rows = useMemo(
    () =>
      requests.filter((r) => {
        if (!isAll && r.status !== statusOfTab) {
          return false;
        }
        if (isAll && statusFilter && r.status !== statusFilter) {
          return false;
        }
        return true;
      }),
    [requests, isAll, statusOfTab, statusFilter],
  );

  const applyAction = (action: CashAction) => {
    setRequests((prev) =>
      prev.map((r) => {
        if (r.id !== action.record.id) {
          return r;
        }
        switch (action.kind) {
          case 'transferred':
            return patchStatus(r, 'TRANSFERRED', {
              transferredAction: { actionAt: new Date().toISOString(), byUser: ADMIN_NAME },
            });
          case 'account-invalid':
            return patchStatus(r, 'PAYMENT_ACCOUNT_INVALID');
          case 'received-completed':
            return patchStatus(r, 'COMPLETED');
          case 'complaint-correct':
            // Khiếu nại đúng → hoàn thành (resolveComplaint state TRUE doltech).
            return patchStatus(r, 'COMPLETED');
          case 'complaint-incorrect':
            // Khiếu nại sai → trả về đã chuyển tiền (resolveComplaint state FALSE).
            return patchStatus(r, 'TRANSFERRED');
        }
      }),
    );
    setCashAction(null);
    setCashRequest(null);
    setViewDetail(null);
  };

  const columns: Array<TableColumn<ReferralWithdrawalRequest>> = [
    {
      key: 'user',
      title: 'người dùng',
      render: (r) => (
        <div className="rfo-cell">
          <span className="rfo-cell-primary rfo-ellipsis" title={r.referrerUser.name}>
            {r.referrerUser.name}
          </span>
          <span className="rfo-cell-sub rfo-ellipsis">{r.referrerUser.phone}</span>
          <span className="rfo-cell-sub rfo-ellipsis">{r.referrerUser.email}</span>
        </div>
      ),
    },
    {
      key: 'amount',
      title: 'số tiền',
      render: (r) => <span className="rfo-cell-primary">{formatThousand(r.requestAmount)}đ</span>,
    },
    {
      key: 'transfer-type',
      title: 'hình thức',
      render: (r) => <span className="rfo-cell-primary">{BANK_ACCOUNT_TYPE_DISPLAY_TEXT[r.transferType]}</span>,
    },
    // 'ngày yêu cầu' — hidden khi REQUEST_COMPLAINT (parity columns hook).
    ...((statusOfTab !== 'REQUEST_COMPLAINT')
      ? [{
          key: 'created-at',
          title: 'ngày yêu cầu',
          render: (r: ReferralWithdrawalRequest) => (
            <span className="rfo-cell-primary">{formatDateTime2(r.createdAt)}</span>
          ),
        } satisfies TableColumn<ReferralWithdrawalRequest>]
      : []),
    // 'ngày chuyển tiền' — chỉ TRANSFERRED + REQUEST_COMPLAINT (single-status).
    ...((!isAll && (statusOfTab === 'TRANSFERRED' || statusOfTab === 'REQUEST_COMPLAINT'))
      ? [{
          key: 'transferred',
          title: 'ngày chuyển tiền',
          render: (r: ReferralWithdrawalRequest) => (
            <div className="rfo-cell">
              <span className="rfo-cell-primary">{r.transferredAction ? formatDateTime2(r.transferredAction.actionAt) : '-'}</span>
              <span className="rfo-cell-sub">bởi {r.transferredAction?.byUser ?? '-'}</span>
            </div>
          ),
        } satisfies TableColumn<ReferralWithdrawalRequest>]
      : []),
    // 'khiếu nại' — chỉ REQUEST_COMPLAINT.
    ...(statusOfTab === 'REQUEST_COMPLAINT'
      ? [{
          key: 'complaint',
          title: 'khiếu nại',
          render: (r: ReferralWithdrawalRequest) => (
            <div className="rfo-cell">
              <span className="rfo-cell-primary">{r.requestComplaintReason ?? '-'}</span>
              <span className="rfo-cell-sub">{r.requestComplaintAt ? formatDateTime2(r.requestComplaintAt) : ''}</span>
            </div>
          ),
        } satisfies TableColumn<ReferralWithdrawalRequest>]
      : []),
    // 'ngày xác nhận' — chỉ PAYMENT_ACCOUNT_INVALID.
    ...(statusOfTab === 'PAYMENT_ACCOUNT_INVALID'
      ? [{
          key: 'status-at',
          title: 'ngày xác nhận',
          render: (r: ReferralWithdrawalRequest) => (
            <span className="rfo-cell-primary">{r.statusAt ? formatDateTime2(r.statusAt) : '-'}</span>
          ),
        } satisfies TableColumn<ReferralWithdrawalRequest>]
      : []),
    // 'xác nhận đã nhận tiền' — chỉ COMPLETED.
    ...(statusOfTab === 'COMPLETED'
      ? [{
          key: 'completed-at',
          title: 'xác nhận đã nhận tiền',
          render: (r: ReferralWithdrawalRequest) => (
            <span className="rfo-cell-primary">{r.statusAt ? formatDateTime2(r.statusAt) : '-'}</span>
          ),
        } satisfies TableColumn<ReferralWithdrawalRequest>]
      : []),
    // 'trạng thái' — chỉ type 'all' (Tất cả yêu cầu).
    ...(isAll
      ? [{
          key: 'status',
          title: 'trạng thái',
          render: (r: ReferralWithdrawalRequest) => <CellWithdrawalStatus record={r} />,
        } satisfies TableColumn<ReferralWithdrawalRequest>]
      : []),
    {
      key: 'actions',
      title: '',
      render: (r) => (
        <ViewLink
          text="View"
          ariaLabel={`View yêu cầu rút tiền ${r.referrerUser.name}`}
          onClick={() => (r.status === 'PENDING' ? setCashRequest(r) : setViewDetail(r))}
        />
      ),
    },
  ];

  const footerUnit = 'yêu cầu';

  return (
    <div data-testid="referral-withdrawal-area" className="rfo-area">
      <SubTabBar
        tabs={WITHDRAWAL_SUB_TABS}
        activeKey={activeTab}
        onChange={(key) => onSubChange(key as WithdrawalSubKey)}
        ariaLabel="Yêu cầu rút tiền"
      />
      <StandardTable<ReferralWithdrawalRequest>
        columns={columns}
        dataSource={rows}
        rowKey="id"
        loading={loading}
        searchPlaceholder="Tìm theo tên"
        searchFields={(r) => [r.referrerUser.name, r.referrerUser.phone, r.referrerUser.email]}
        topFilters={
          isAll
            ? [
                {
                  key: 'status',
                  ariaLabel: 'Lọc Trạng thái',
                  options: TRANSACTION_STATUS_FILTER_OPTIONS.map((o) => ({ ...o })),
                  value: statusFilter,
                  onChange: setStatusFilter,
                },
              ]
            : []
        }
        emptyMessage="Không có yêu cầu rút tiền nào khớp bộ lọc"
      />
      <p className="rfo-footer-count" style={{ margin: 0 }}>
        {rows.length} {footerUnit}
      </p>

      {/* ModalCashRequest — PENDING: 'Yêu cầu rút tiền' + Sai tài khoản / Xác nhận chuyển tiền */}
      <Modal
        open={cashRequest !== null}
        onCancel={() => setCashRequest(null)}
        title="Yêu cầu rút tiền"
        footer={
          <div className="rfo-modal-actions">
            <button
              type="button"
              className="rfo-btn-secondary"
              onClick={() => cashRequest && setCashAction({ kind: 'account-invalid', record: cashRequest })}
            >
              Sai tài khoản
            </button>
            <button
              type="button"
              className="rfo-btn-primary"
              onClick={() => cashRequest && setCashAction({ kind: 'transferred', record: cashRequest })}
            >
              Xác nhận chuyển tiền
            </button>
          </div>
        }
      >
        {cashRequest && <CashRequestInfoGroups record={cashRequest} />}
      </Modal>

      {/* ModalCashViewDetail — sau PENDING: xem chi tiết + hành động theo trạng thái */}
      <Modal
        open={viewDetail !== null}
        onCancel={() => setViewDetail(null)}
        title="Chi tiết yêu cầu rút tiền"
        footer={
          <div className="rfo-modal-actions">
            <button type="button" className="rfo-btn-secondary" onClick={() => setViewDetail(null)}>
              Đóng
            </button>
            {viewDetail?.status === 'TRANSFERRED' && (
              <button
                type="button"
                className="rfo-btn-primary"
                onClick={() => viewDetail && setCashAction({ kind: 'received-completed', record: viewDetail })}
              >
                Xác nhận đã nhận tiền
              </button>
            )}
            {viewDetail?.status === 'REQUEST_COMPLAINT' && (
              <>
                <button
                  type="button"
                  className="rfo-btn-secondary"
                  onClick={() => viewDetail && setCashAction({ kind: 'complaint-incorrect', record: viewDetail })}
                >
                  Xác nhận khiếu nại sai
                </button>
                <button
                  type="button"
                  className="rfo-btn-primary"
                  onClick={() => viewDetail && setCashAction({ kind: 'complaint-correct', record: viewDetail })}
                >
                  Xác nhận khiếu nại đúng
                </button>
              </>
            )}
          </div>
        }
      >
        {viewDetail && (
          <>
            <CashRequestInfoGroups record={viewDetail} />
            {viewDetail.status === 'REQUEST_COMPLAINT' && (
              <div className="rfo-modal-block">
                <SectionTitle text="khiếu nại" />
                <InfoItem label="Lý do khiếu nại" content={viewDetail.requestComplaintReason} />
                <InfoItem label="Ngày khiếu nại" content={formatDateTime6(viewDetail.requestComplaintAt)} />
              </div>
            )}
            <div className="rfo-modal-block">
              <SectionTitle text="trạng thái" />
              <CellWithdrawalStatus record={viewDetail} />
              <div className="rfo-history-list">
                {viewDetail.histories.map((h, idx) => (
                  <p key={idx} className="rfo-history-item" style={{ margin: 0 }}>
                    {h.displayText} — {formatDateTime6(h.actionAt)} (bởi {h.byUser})
                  </p>
                ))}
              </div>
            </div>
          </>
        )}
      </Modal>

      {/* Modal xác nhận — ModalCashTransferConfirmation / ReceivedCompleted / Complaint */}
      <Modal
        open={cashAction !== null}
        onCancel={() => setCashAction(null)}
        title={
          cashAction?.kind === 'transferred'
            ? 'Xác nhận chuyển tiền'
            : cashAction?.kind === 'account-invalid'
              ? 'Sai thông tin tài khoản'
              : cashAction?.kind === 'received-completed'
                ? 'Xác nhận đã nhận tiền'
                : cashAction?.kind === 'complaint-correct'
                  ? 'Xác nhận khiếu nại đúng'
                  : 'Xác nhận khiếu nại sai'
        }
        footer={
          <div className="rfo-modal-actions">
            <button type="button" className="rfo-btn-secondary" onClick={() => setCashAction(null)}>
              Quay lại
            </button>
            <button type="button" className="rfo-btn-primary" onClick={() => cashAction && applyAction(cashAction)}>
              Hoàn thành
            </button>
          </div>
        }
      >
        <p className="rfo-modal-desc" style={{ margin: 0 }}>
          {cashAction?.kind === 'transferred' &&
            'Đính kèm hình ảnh chuyển tiền thành công (evidence stand-in) trước khi hoàn thành.'}
          {cashAction?.kind === 'account-invalid' &&
            `Đính kèm hình ảnh xác nhận sai tài khoản — yêu cầu của ${cashAction.record.referrerUser.name} sẽ chuyển sang trạng thái sai tài khoản.`}
          {cashAction?.kind === 'received-completed' &&
            `Xác nhận ${cashAction.record.referrerUser.name} đã nhận đủ ${formatThousand(cashAction.record.requestAmount)}đ?`}
          {cashAction?.kind === 'complaint-correct' &&
            'Khiếu nại đúng — yêu cầu sẽ chuyển sang trạng thái hoàn thành.'}
          {cashAction?.kind === 'complaint-incorrect' &&
            'Khiếu nại sai — yêu cầu sẽ trở về trạng thái đã chuyển tiền.'}
        </p>
      </Modal>
    </div>
  );
}

export const WITHDRAWAL_AREA_CSS = `
.rfo-modal-block { display: grid; gap: 10px; padding: 16px 0; border-bottom: 1px solid ${colorsV2.gray20}; }
.rfo-modal-block:last-child { border-bottom: none; }
.rfo-history-list { display: grid; gap: 4px; }
`;

export const WITHDRAWAL_TABS_CSS = `${SUB_TABS_CSS}\n${WITHDRAWAL_AREA_CSS}\n${REFERRAL_CELLS_CSS}`;
