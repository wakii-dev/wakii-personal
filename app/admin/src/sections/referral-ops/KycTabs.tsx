// KYC area ('Định danh tài khoản') — port 1:1 doltech identity-management
// (ReferralIdentityWaitingForApproval/Approved/RejectedManagementListing):
//   ① Chờ duyệt   (waiting-for-approval → waiting_for_approval_identify_account_management)
//   ② Bị từ chối  (rejected → rejected_identify_account_management)
//   ③ Đã duyệt    (approved → approved_identify_account_management)
// Columns port useReferralIdentityWaitingForApprovalListingTableColumns: người dùng ·
// ngày sinh,giới tính · Đối tượng · nghề nghiệp,công ty · lý do tham gia ·
// Ngày tạo tài khoản · Ngày gửi định danh (đổi nhãn theo tab: Ngày từ chối/Ngày duyệt) ·
// View. Drawer port ModalIdentityCardAction (thông tin cần duyệt + ảnh CCCD + thông
// tin tài khoản + lịch sử từ chối) — actions Duyệt/Từ chối (reason select)/Hủy duyệt/
// Duyệt lại → modal confirm + state mock cục bộ (mission yêu cầu).
import { useMemo, useState } from 'react';
import { Drawer, Modal, Select, type TableColumn } from '@wakii/ui-kit';
import { colorsV2 } from '@wakii/fe-shared/dol-theme';
import {
  GENDER_CONTENT,
  JOB_CONTENT,
  REJECTED_IDENTITY_CARD_REASON_DISPLAY_TEXT,
  type RejectedIdentityCardReason,
} from '../../data/referral-ops-constants.js';
import {
  IDENTITY_CARDS_ALL,
  type ReferralIdentityCard,
} from '../../data/referral-ops-identity.js';
import { ViewLink } from '../assignment/cells.js';
import { StandardTable, useMockLatency } from '../assignment/StandardTable.js';
import { formatDateTime2, formatDateTime6 } from '../assignment/utils.js';
import { InfoItem, REFERRAL_CELLS_CSS, SectionTitle } from './cells.js';
import { SubTabBar, SUB_TABS_CSS, type ReferralSubTab } from './sub-tabs.js';

export const KYC_SUB_TABS: ReadonlyArray<ReferralSubTab> = [
  {
    label: 'Chờ duyệt',
    menuId: 'waiting_for_approval_identify_account_management',
  },
  { label: 'Bị từ chối', menuId: 'rejected_identify_account_management' },
  { label: 'Đã duyệt', menuId: 'approved_identify_account_management' },
];

export type KycSubKey = (typeof KYC_SUB_TABS)[number]['menuId'];

type RejectAction = { card: ReferralIdentityCard; reason: RejectedIdentityCardReason | '' };
type ConfirmAction =
  | { kind: 'approve' | 'cancel-approve' | 're-approve'; card: ReferralIdentityCard }
  | { kind: 'reject'; card: ReferralIdentityCard };

const ADMIN_NAME = 'Admin Referral';

/** Cột 'Ngày gửi định danh' đổi nhãn theo tab (currentAction date ở rejected/approved). */
const DATE_COLUMN_TITLE: Record<KycSubKey, string> = {
  waiting_for_approval_identify_account_management: 'Ngày gửi định danh',
  rejected_identify_account_management: 'Ngày từ chối',
  approved_identify_account_management: 'Ngày duyệt',
};

export function KycArea({
  activeKey,
  onSubChange,
}: {
  activeKey: KycSubKey;
  onSubChange: (key: KycSubKey) => void;
}) {
  const [cards, setCards] = useState<ReferralIdentityCard[]>(IDENTITY_CARDS_ALL);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<ConfirmAction | null>(null);
  const [reject, setReject] = useState<RejectAction | null>(null);
  const loading = useMockLatency([activeKey]);

  const activeTab = (KYC_SUB_TABS.find((t) => t.menuId === activeKey) ?? KYC_SUB_TABS[0]).menuId as KycSubKey;
  const statusFilter: ReferralIdentityCard['status'] =
    activeTab === 'waiting_for_approval_identify_account_management'
      ? 'WAITING_FOR_APPROVAL'
      : activeTab === 'rejected_identify_account_management'
        ? 'REJECTED'
        : 'APPROVED';

  const rows = useMemo(() => cards.filter((c) => c.status === statusFilter), [cards, statusFilter]);
  const detail = detailId ? (cards.find((c) => c.id === detailId) ?? null) : null;

  const approveCard = (card: ReferralIdentityCard) => {
    setCards((prev) =>
      prev.map((c) =>
        c.id === card.id
          ? {
              ...c,
              status: 'APPROVED',
              canCancelApproval: true,
              currentAction: { byUser: ADMIN_NAME, actionAt: new Date().toISOString() },
            }
          : c,
      ),
    );
    setConfirmAction(null);
    setDetailId(null);
  };

  const cancelApprove = (card: ReferralIdentityCard) => {
    setCards((prev) =>
      prev.map((c) =>
        c.id === card.id
          ? {
              ...c,
              status: 'WAITING_FOR_APPROVAL',
              canCancelApproval: false,
              currentAction: undefined,
            }
          : c,
      ),
    );
    setConfirmAction(null);
    setDetailId(null);
  };

  const rejectCard = () => {
    if (!reject || !reject.reason) {
      return;
    }
    setCards((prev) =>
      prev.map((c) =>
        c.id === reject.card.id
          ? {
              ...c,
              status: 'REJECTED',
              canCancelApproval: false,
              currentAction: { byUser: ADMIN_NAME, actionAt: new Date().toISOString(), reason: reject.reason as RejectedIdentityCardReason },
            }
          : c,
      ),
    );
    setReject(null);
    setDetailId(null);
  };

  const drawerTitle =
    statusFilter === 'WAITING_FOR_APPROVAL'
      ? 'Định danh chờ duyệt'
      : statusFilter === 'APPROVED'
        ? 'Định danh đã duyệt'
        : 'Định danh bị từ chối';

  const columns: Array<TableColumn<ReferralIdentityCard>> = [
    {
      key: 'user',
      title: 'người dùng',
      render: (c) => (
        <div className="rfo-cell">
          <span className="rfo-cell-primary rfo-ellipsis" title={c.referrerUser.name}>
            {c.referrerUser.name}
          </span>
          <span className="rfo-cell-sub rfo-ellipsis">{c.referrerUser.phone}</span>
          <span className="rfo-cell-sub rfo-ellipsis">{c.referrerUser.email}</span>
        </div>
      ),
    },
    {
      key: 'dob-gender',
      title: 'ngày sinh/giới tính',
      render: (c) => (
        <div className="rfo-cell">
          <span className="rfo-cell-primary">{formatDateTime2(c.referrerUser.dob).split(', ')[1]}</span>
          <span className="rfo-cell-sub">{GENDER_CONTENT[c.referrerUser.gender]}</span>
        </div>
      ),
    },
    {
      key: 'role',
      title: 'Đối tượng',
      render: (c) => <span className="rfo-cell-primary">{JOB_CONTENT[c.referrerUser.job]}</span>,
    },
    {
      key: 'job',
      title: 'nghề nghiệp/công ty',
      render: (c) => (
        <div className="rfo-cell">
          <span className="rfo-cell-primary rfo-ellipsis" title={JOB_CONTENT[c.referrerUser.job]}>
            {JOB_CONTENT[c.referrerUser.job]}
          </span>
          <span className="rfo-cell-sub rfo-ellipsis">{c.referrerUser.relatedJobInfo}</span>
          {!c.referrerUser.jobVerified && (
            <span className="rfo-cell-sub" style={{ color: colorsV2.yellow120 }}>
              Chưa xác thực nghề nghiệp
            </span>
          )}
        </div>
      ),
    },
    {
      key: 'reason',
      title: 'lý do tham gia',
      render: (c) => (
        <span className="rfo-cell-sub rfo-ellipsis" title={c.referrerUser.note}>
          {c.referrerUser.note}
        </span>
      ),
    },
    {
      key: 'account-created',
      title: 'Ngày tạo tài khoản',
      render: (c) => <span className="rfo-cell-primary">{formatDateTime2(c.referrerUser.createdAt)}</span>,
    },
    {
      key: 'submitted',
      title: DATE_COLUMN_TITLE[activeTab],
      render: (c) => {
        const date =
          activeTab === 'waiting_for_approval_identify_account_management'
            ? c.createdAt
            : (c.currentAction?.actionAt ?? c.createdAt);
        return (
          <div className="rfo-cell">
            <span className="rfo-cell-primary">{formatDateTime2(date)}</span>
            {activeTab === 'rejected_identify_account_management' && c.currentAction?.reason && (
              <span className="rfo-cell-sub rfo-ellipsis">
                {REJECTED_IDENTITY_CARD_REASON_DISPLAY_TEXT[c.currentAction.reason]}
              </span>
            )}
          </div>
        );
      },
    },
    {
      key: 'actions',
      title: '',
      render: (c) => (
        <span className="rfo-row-actions">
          <ViewLink text="View" ariaLabel={`View định danh ${c.referrerUser.name}`} onClick={() => setDetailId(c.id)} />
        </span>
      ),
    },
  ];

  return (
    <div data-testid="referral-kyc-area" className="rfo-area">
      <SubTabBar
        tabs={KYC_SUB_TABS}
        activeKey={activeTab}
        onChange={(key) => onSubChange(key as KycSubKey)}
        ariaLabel="Định danh tài khoản"
      />
      <StandardTable<ReferralIdentityCard>
        columns={columns}
        dataSource={rows}
        rowKey="id"
        loading={loading}
        searchPlaceholder="Tìm theo tên, sdt, email"
        searchFields={(c) => [c.referrerUser.name, c.referrerUser.phone, c.referrerUser.email]}
        emptyMessage="Không có định danh nào khớp bộ lọc"
      />
      <p className="rfo-footer-count" style={{ margin: 0 }}>
        {rows.length} người
      </p>

      <Drawer open={detail !== null} onClose={() => setDetailId(null)} title={drawerTitle} width={624}>
        {detail && (
          <div className="rfo-ic-drawer">
            <div className="rfo-drawer-block">
              <div className="rfo-drawer-block-head">
                <SectionTitle
                  text={
                    statusFilter === 'WAITING_FOR_APPROVAL'
                      ? 'thông tin cần duyệt'
                      : statusFilter === 'APPROVED'
                        ? 'thông tin đã duyệt'
                        : 'thông tin định danh'
                  }
                />
                <span className="rfo-cell-sub">
                  {statusFilter === 'WAITING_FOR_APPROVAL'
                    ? `Gửi định danh lúc ${formatDateTime6(detail.createdAt)}`
                    : `${statusFilter === 'APPROVED' ? 'Duyệt' : 'Từ chối'} bởi ${detail.currentAction?.byUser ?? '-'} lúc ${formatDateTime6(detail.currentAction?.actionAt)}`}
                </span>
              </div>
              <InfoItem label="Họ tên" content={detail.cardName} />
              <InfoItem label="Ngày sinh" content={formatDateTime2(detail.cardDob).split(', ')[1]} />
              <InfoItem label="Giới tính" content={GENDER_CONTENT[detail.cardGender]} />
              {statusFilter === 'REJECTED' && (
                <InfoItem
                  label="Lý do từ chối"
                  danger
                  content={
                    detail.currentAction?.reason
                      ? REJECTED_IDENTITY_CARD_REASON_DISPLAY_TEXT[detail.currentAction.reason]
                      : 'N/A'
                  }
                />
              )}
              <div className="rfo-ic-images">
                <img src={detail.frontImage} alt="ic-front-image" />
                <img src={detail.backImage} alt="ic-back-image" />
              </div>
              <div className="rfo-drawer-actions">
                {statusFilter === 'WAITING_FOR_APPROVAL' && (
                  <>
                    <button
                      type="button"
                      className="rfo-btn-secondary"
                      onClick={() => setReject({ card: detail, reason: '' })}
                    >
                      Từ chối
                    </button>
                    <button
                      type="button"
                      className="rfo-btn-primary"
                      onClick={() => setConfirmAction({ kind: 'approve', card: detail })}
                    >
                      Duyệt
                    </button>
                  </>
                )}
                {statusFilter === 'APPROVED' && detail.canCancelApproval && (
                  <button
                    type="button"
                    className="rfo-btn-danger-link"
                    onClick={() => setConfirmAction({ kind: 'cancel-approve', card: detail })}
                  >
                    Hủy duyệt
                  </button>
                )}
                {statusFilter === 'REJECTED' && (
                  <button
                    type="button"
                    className="rfo-btn-secondary"
                    onClick={() => setConfirmAction({ kind: 're-approve', card: detail })}
                  >
                    Duyệt lại
                  </button>
                )}
              </div>
            </div>
            <div className="rfo-drawer-block">
              <div className="rfo-drawer-block-head">
                <SectionTitle text="Thông tin tài khoản" />
                <span className="rfo-cell-sub">
                  Tạo tài khoản lúc {formatDateTime6(detail.referrerUser.createdAt)}
                </span>
              </div>
              <InfoItem label="Họ tên" content={detail.referrerUser.name} />
              <InfoItem label="Số điện thoại" content={detail.referrerUser.phone} />
              <InfoItem label="Email" content={detail.referrerUser.email} />
              <InfoItem label="Ngày sinh" content={formatDateTime2(detail.referrerUser.dob).split(', ')[1]} />
              <InfoItem label="Giới tính" content={GENDER_CONTENT[detail.referrerUser.gender]} />
              <InfoItem label="Nghề nghiệp" content={JOB_CONTENT[detail.referrerUser.job]} />
              <InfoItem label="Trường học" content={detail.referrerUser.relatedJobInfo} />
              <InfoItem label="Lý do tham gia" content={detail.referrerUser.note} />
            </div>
            {statusFilter === 'APPROVED' && Boolean(detail.rejectHistories?.length) && (
              <div className="rfo-drawer-block">
                <SectionTitle text="lịch sử từ chối" />
                {detail.rejectHistories?.map((h, idx) => (
                  <p key={idx} className="rfo-history-item" style={{ margin: 0 }}>
                    {REJECTED_IDENTITY_CARD_REASON_DISPLAY_TEXT[h.reason ?? 'OTHER']} —{' '}
                    {formatDateTime6(h.actionAt)} (bởi {h.byUser})
                  </p>
                ))}
              </div>
            )}
          </div>
        )}
      </Drawer>

      {/* Modal từ chối — PopupRejectUserIdentityCardAccount (reason select + confirm) */}
      <Modal
        open={reject !== null}
        onCancel={() => setReject(null)}
        title={`Từ chối định danh — ${reject?.card.referrerUser.name ?? ''}`}
        footer={
          <div className="rfo-modal-actions">
            <button type="button" className="rfo-btn-secondary" onClick={() => setReject(null)}>
              Huỷ
            </button>
            <button
              type="button"
              className="rfo-btn-danger"
              disabled={!reject?.reason}
              onClick={rejectCard}
            >
              Xác nhận từ chối
            </button>
          </div>
        }
      >
        <div className="rfo-modal-form">
          <p className="rfo-modal-desc" style={{ margin: 0 }}>
            Chọn lý do từ chối — người dùng sẽ nhận thông báo kèm lý do này.
          </p>
          <Select
            ariaLabel="Lý do từ chối"
            placeholder="Chọn lý do"
            value={reject?.reason ?? ''}
            onChange={(value) => setReject((prev) => (prev ? { ...prev, reason: value as RejectedIdentityCardReason } : prev))}
            options={[
              { value: '', label: 'Chọn lý do' },
              ...(Object.keys(REJECTED_IDENTITY_CARD_REASON_DISPLAY_TEXT) as RejectedIdentityCardReason[]).map(
                (value) => ({ value, label: REJECTED_IDENTITY_CARD_REASON_DISPLAY_TEXT[value] }),
              ),
            ]}
          />
        </div>
      </Modal>

      {/* Modal confirm — ModalPortalConfirmGeneral doltech (Duyệt/Hủy duyệt/Duyệt lại) */}
      <Modal
        open={confirmAction !== null}
        onCancel={() => setConfirmAction(null)}
        title={
          confirmAction?.kind === 'cancel-approve'
            ? 'Hủy duyệt'
            : confirmAction?.kind === 're-approve'
              ? 'Duyệt lại định danh'
              : 'Duyệt định danh'
        }
        footer={
          <div className="rfo-modal-actions">
            <button type="button" className="rfo-btn-secondary" onClick={() => setConfirmAction(null)}>
              {confirmAction?.kind === 'cancel-approve' ? 'Cancel' : 'Huỷ'}
            </button>
            <button
              type="button"
              className="rfo-btn-primary"
              onClick={() => {
                if (!confirmAction) {
                  return;
                }
                if (confirmAction.kind === 'cancel-approve') {
                  cancelApprove(confirmAction.card);
                } else {
                  approveCard(confirmAction.card);
                }
              }}
            >
              OK
            </button>
          </div>
        }
      >
        <p className="rfo-modal-desc" style={{ margin: 0 }}>
          {confirmAction?.kind === 'cancel-approve'
            ? 'Định danh của người dùng này sẽ trở về trạng thái chờ duyệt. Bạn có chắc muốn hủy duyệt?'
            : confirmAction?.kind === 're-approve'
              ? `Định danh của ${confirmAction.card.referrerUser.name} sẽ chuyển sang đã duyệt. Bạn có chắc muốn duyệt lại?`
              : `Xác nhận thông tin CCCD khớp hồ sơ của ${confirmAction?.card.referrerUser.name ?? ''}?`}
        </p>
      </Modal>
    </div>
  );
}

export const KYC_AREA_CSS = `
.rfo-area { display: grid; gap: 16px; min-width: 0; }
.rfo-footer-count { font-size: 13px; line-height: 20px; color: ${colorsV2.gray120}; text-align: right; }
.rfo-ic-drawer { display: grid; gap: 0; }
.rfo-drawer-block { display: grid; gap: 12px; padding: 20px 0; border-bottom: 1px solid ${colorsV2.gray20}; }
.rfo-drawer-block:last-child { border-bottom: none; }
.rfo-drawer-block-head { display: flex; justify-content: space-between; align-items: baseline; gap: 12px; flex-wrap: wrap; }
.rfo-ic-images { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
.rfo-ic-images img { width: 100%; border-radius: 8px; object-fit: cover; aspect-ratio: 4 / 3; background: ${colorsV2.neutral10}; border: 1px solid ${colorsV2.gray20}; }
.rfo-drawer-actions { display: flex; justify-content: flex-end; gap: 8px; }
.rfo-history-item { font-size: 13px; line-height: 20px; color: ${colorsV2.black60}; }
.rfo-modal-form { display: grid; gap: 12px; }
.rfo-modal-desc { font-size: 14px; line-height: 20px; color: ${colorsV2.gray120}; }
.rfo-modal-actions { display: flex; justify-content: flex-end; gap: 8px; }
.rfo-btn-primary { border: none; cursor: pointer; padding: 8px 16px; border-radius: 8px; font-size: 14px; line-height: 20px; font-weight: 600; background: ${colorsV2.primary100}; color: ${colorsV2.white100}; }
.rfo-btn-primary:disabled { opacity: 0.5; cursor: default; }
.rfo-btn-secondary { border: 1px solid ${colorsV2.gray20}; background: ${colorsV2.white100}; cursor: pointer; padding: 8px 16px; border-radius: 8px; font-size: 14px; line-height: 20px; font-weight: 500; color: ${colorsV2.gray120}; }
.rfo-btn-danger { border: none; cursor: pointer; padding: 8px 16px; border-radius: 8px; font-size: 14px; line-height: 20px; font-weight: 600; background: ${colorsV2.red100}; color: ${colorsV2.white100}; }
.rfo-btn-danger:disabled { opacity: 0.5; cursor: default; }
.rfo-btn-danger-link { border: none; background: none; cursor: pointer; padding: 8px 16px; border-radius: 8px; font-size: 14px; line-height: 20px; font-weight: 600; color: ${colorsV2.red100}; }
`;

export const KYC_TABS_CSS = `${SUB_TABS_CSS}\n${KYC_AREA_CSS}\n${REFERRAL_CELLS_CSS}`;
