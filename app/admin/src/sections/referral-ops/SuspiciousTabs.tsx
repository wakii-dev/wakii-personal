// Suspicious area ('Hành vi đáng ngờ') — port 1:1 doltech suspicious-activity
// (ReferralSuspiciousActivityByEc/ByUserListing): ① Theo EC ② Theo người dùng.
// Columns port useTableManagementListingTableColumns (user/ec · hành vi đáng ngờ ·
// ngày phát hiện · trạng thái · ngày xử lý · View). Drawer port
// SideDrawerDetailSuspiciousActivityByUser/ByEC — 'Thông tin chung về hành vi đáng
// ngờ' + 'Người dùng liên quan' + Ghi chú xử lý + button 'Đã xử lý' (header) →
// modal confirm + state mock cục bộ.
import { useMemo, useState } from 'react';
import { Drawer, Modal, Textarea, type TableColumn } from '@wakii/ui-kit';
import { colorsV2 } from '@wakii/fe-shared/dol-theme';
import {
  SUSPICIOUS_BEHAVIOR_TYPE_DISPLAY_TEXT,
  type SuspiciousBehaviorType,
} from '../../data/referral-ops-constants.js';
import {
  SUSPICIOUS_BY_EC,
  SUSPICIOUS_BY_USER,
  type ReferralSuspiciousActivity,
} from '../../data/referral-ops-suspicious.js';
import { ViewLink } from '../assignment/cells.js';
import { StandardTable, useMockLatency } from '../assignment/StandardTable.js';
import { formatDateTime2, formatDateTime6 } from '../assignment/utils.js';
import {
  CellGeneralText,
  CellSuspiciousStatus,
  InfoItem,
  REFERRAL_CELLS_CSS,
  SectionTitle,
} from './cells.js';
import { SubTabBar, SUB_TABS_CSS, type ReferralSubTab } from './sub-tabs.js';

export const SUSPICIOUS_SUB_TABS: ReadonlyArray<ReferralSubTab> = [
  { label: 'Theo EC', menuId: 'suspicious_activity_by_ec' },
  { label: 'Theo người dùng', menuId: 'suspicious_activity_by_user' },
];

export type SuspiciousSubKey = (typeof SUSPICIOUS_SUB_TABS)[number]['menuId'];

const ADMIN_NAME = 'Admin Referral';

const SOURCE_BY_KEY: Record<SuspiciousSubKey, ReferralSuspiciousActivity[]> = {
  suspicious_activity_by_ec: SUSPICIOUS_BY_EC,
  suspicious_activity_by_user: SUSPICIOUS_BY_USER,
};

export function SuspiciousArea({
  activeKey,
  onSubChange,
}: {
  activeKey: SuspiciousSubKey;
  onSubChange: (key: SuspiciousSubKey) => void;
}) {
  const [stores, setStores] = useState<Record<SuspiciousSubKey, ReferralSuspiciousActivity[]>>({
    suspicious_activity_by_ec: SUSPICIOUS_BY_EC,
    suspicious_activity_by_user: SUSPICIOUS_BY_USER,
  });
  const [detail, setDetail] = useState<ReferralSuspiciousActivity | null>(null);
  const [resolveDraft, setResolveDraft] = useState('');
  const [confirming, setConfirming] = useState<ReferralSuspiciousActivity | null>(null);
  const loading = useMockLatency([activeKey]);

  const activeTab = (SUSPICIOUS_SUB_TABS.find((t) => t.menuId === activeKey) ?? SUSPICIOUS_SUB_TABS[0]).menuId as SuspiciousSubKey;
  const rows = useMemo(() => stores[activeTab] ?? [], [stores, activeTab]);

  const resolveActivity = () => {
    if (!confirming) {
      return;
    }
    setStores((prev) => ({
      ...prev,
      [activeTab]: (prev[activeTab] ?? []).map((a) =>
        a.id === confirming.id
          ? {
              ...a,
              status: 'COMPLETED',
              resolveAction: {
                actionAt: new Date().toISOString(),
                byUser: ADMIN_NAME,
                reason: resolveDraft.trim() || undefined,
              },
            }
          : a,
      ),
    }));
    setConfirming(null);
    setDetail(null);
    setResolveDraft('');
  };

  const columns: Array<TableColumn<ReferralSuspiciousActivity>> = [
    {
      key: 'user',
      title: activeTab === 'suspicious_activity_by_ec' ? 'ec' : 'người dùng',
      render: (a) => <CellGeneralText text={a.user.name} subTexts={[a.user.phone, a.user.email]} />,
    },
    {
      key: 'behavior',
      title: 'hành vi đáng ngờ',
      render: (a) => (
        <span className="rfo-cell-sub" title={SUSPICIOUS_BEHAVIOR_TYPE_DISPLAY_TEXT[a.type as SuspiciousBehaviorType]}>
          {SUSPICIOUS_BEHAVIOR_TYPE_DISPLAY_TEXT[a.type as SuspiciousBehaviorType] ?? a.type}
        </span>
      ),
    },
    {
      key: 'detected-at',
      title: 'ngày phát hiện',
      render: (a) => <span className="rfo-cell-primary">{formatDateTime2(a.createdAt)}</span>,
    },
    {
      key: 'status',
      title: 'trạng thái',
      render: (a) => <CellSuspiciousStatus status={a.status} />,
    },
    {
      key: 'resolved-at',
      title: 'ngày xử lý',
      render: (a) => (
        <div className="rfo-cell">
          <span className="rfo-cell-primary">{a.resolveAction ? formatDateTime2(a.resolveAction.actionAt) : '-'}</span>
          <span className="rfo-cell-sub">bởi {a.resolveAction?.byUser ?? '-'}</span>
        </div>
      ),
    },
    {
      key: 'actions',
      title: '',
      render: (a) => (
        <ViewLink
          text="View"
          ariaLabel={`View hành vi đáng ngờ ${a.user.name}`}
          onClick={() => {
            setDetail(a);
            setResolveDraft(a.resolveAction?.reason ?? '');
          }}
        />
      ),
    },
  ];

  return (
    <div data-testid="referral-suspicious-area" className="rfo-area">
      <SubTabBar
        tabs={SUSPICIOUS_SUB_TABS}
        activeKey={activeTab}
        onChange={(key) => onSubChange(key as SuspiciousSubKey)}
        ariaLabel="Hành vi đáng ngờ"
      />
      <StandardTable<ReferralSuspiciousActivity>
        columns={columns}
        dataSource={rows}
        rowKey="id"
        loading={loading}
        searchPlaceholder="Tìm theo tên"
        searchFields={(a) => [a.user.name, a.user.phone, a.user.email]}
        emptyMessage="Không có hành vi đáng ngờ nào khớp bộ lọc"
      />
      <p className="rfo-footer-count" style={{ margin: 0 }}>
        {rows.length} sự kiện
      </p>

      <Drawer
        open={detail !== null}
        onClose={() => setDetail(null)}
        title={
          activeTab === 'suspicious_activity_by_ec'
            ? 'Hành vi đáng ngờ theo EC'
            : 'Hành vi đáng ngờ theo người dùng'
        }
        width={624}
      >
        {detail && (
          <div className="rfo-sa-drawer">
            <div className="rfo-drawer-head">
              <SectionTitle text="Thông tin chung về hành vi đáng ngờ" />
              {detail.status === 'NOT_STARTED' && (
                <button type="button" className="rfo-btn-primary" onClick={() => setConfirming(detail)}>
                  Đã xử lý
                </button>
              )}
            </div>
            <InfoItem label="Ngày phát hiện" content={formatDateTime6(detail.createdAt)} />
            <InfoItem
              label="Loại hành vi"
              content={SUSPICIOUS_BEHAVIOR_TYPE_DISPLAY_TEXT[detail.type as SuspiciousBehaviorType] ?? detail.type}
            />
            <InfoItem label="Chi tiết hành vi" content={detail.note} />
            <InfoItem label="Trạng thái" content={detail.status === 'COMPLETED' ? 'Đã xử lý' : 'Chưa xử lý'} />
            <div className="rfo-sa-note">
              <span className="rfo-info-label">Ghi chú xử lý</span>
              <Textarea
                aria-label="Nhập ghi chú xử lý"
                placeholder="Nhập ghi chú xử lý"
                rows={2}
                value={resolveDraft}
                onChange={(e) => setResolveDraft(e.target.value)}
              />
            </div>
            <div className="rfo-drawer-block">
              <SectionTitle text="Người dùng liên quan" />
              {detail.relateReferrerUsers.map((u) => (
                <div key={u.phone} className="rfo-relate-user">
                  <span className="rfo-cell-primary">{u.name}</span>
                  <span className="rfo-cell-sub">
                    {u.phone} · người giới thiệu: {u.referrerName}
                  </span>
                </div>
              ))}
            </div>
            {detail.resolveAction && (
              <div className="rfo-drawer-block">
                <SectionTitle text="Kết quả xử lý" />
                <InfoItem label="Ngày xử lý" content={formatDateTime6(detail.resolveAction.actionAt)} />
                <InfoItem label="Người xử lý" content={detail.resolveAction.byUser} />
                <InfoItem label="Ghi chú xử lý" content={detail.resolveAction.reason} />
              </div>
            )}
          </div>
        )}
      </Drawer>

      <Modal
        open={confirming !== null}
        onCancel={() => setConfirming(null)}
        title="Đánh dấu đã xử lý"
        footer={
          <div className="rfo-modal-actions">
            <button type="button" className="rfo-btn-secondary" onClick={() => setConfirming(null)}>
              Huỷ
            </button>
            <button type="button" className="rfo-btn-primary" onClick={resolveActivity}>
              Xác nhận
            </button>
          </div>
        }
      >
        <p className="rfo-modal-desc" style={{ margin: 0 }}>
          Xác nhận hành vi đáng ngờ của {confirming?.user.name ?? ''} đã được xử lý?
        </p>
      </Modal>
    </div>
  );
}

export const SUSPICIOUS_AREA_CSS = `
.rfo-sa-drawer { display: grid; gap: 12px; }
.rfo-drawer-head { display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; }
.rfo-sa-note { display: grid; gap: 6px; }
.rfo-info-label { font-size: 12px; line-height: 20px; color: ${colorsV2.gray120}; }
.rfo-drawer-block { display: grid; gap: 10px; padding: 16px 0; border-top: 1px solid ${colorsV2.gray20}; }
.rfo-relate-user { display: grid; gap: 2px; }
`;

export const SUSPICIOUS_TABS_CSS = `${SUB_TABS_CSS}\n${SUSPICIOUS_AREA_CSS}\n${REFERRAL_CELLS_CSS}`;
