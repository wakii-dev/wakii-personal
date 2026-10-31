// Program area ('Chương trình giới thiệu') — port 1:1 doltech program-management
// + user-group-management: ① Quản lý chương trình ② Quản lý nhóm người dùng.
// Columns port useReferralProgramManagementListingTableColumns (tên chương trình +
// status · loại chương trình/áp dụng cho · thời gian diễn ra · giảm giá · tiền
// thưởng · thời gian chờ trả thưởng · HSD mã cá nhân · mã phát hành/user đã tạo/
// đã trả thưởng · mã chung đã trả thưởng · ngày tạo · last modified · action) và
// useUserGroupManagementListingTableColumns (tên nhóm + N người dùng · chương trình
// đặc biệt đang áp dụng · ngày tạo · last modified). Row actions port theo status
// (Xem chi tiết · Xóa UPCOMING · Kết thúc sớm ONGOING) → modal confirm + state mock.
// Gap: Chỉnh sửa/Gia hạn/Thêm số lượng mã + Tạo chương trình/Tạo nhóm chỉ button
// stand-in (form tạo/sửa không port — route detail riêng ở doltech).
import { useMemo, useState } from 'react';
import { Drawer, Descriptions, Modal, type TableColumn } from '@wakii/ui-kit';
import { formatThousand } from '../../data/referral-ops-constants.js';
import {
  REFERRAL_PROGRAMS,
  REFERRAL_USER_GROUPS,
  type ReferralProgram,
  type ReferralUserGroup,
} from '../../data/referral-ops-program.js';
import { ViewLink } from '../assignment/cells.js';
import { StandardTable, useMockLatency } from '../assignment/StandardTable.js';
import { formatDateTime2 } from '../assignment/utils.js';
import {
  CellDateModified,
  CellDayCount,
  CellDuration,
  CellGroupName,
  CellMoney,
  CellProgramName,
  CellProgramType,
  REFERRAL_CELLS_CSS,
} from './cells.js';
import { SubTabBar, SUB_TABS_CSS, type ReferralSubTab } from './sub-tabs.js';

export const PROGRAM_SUB_TABS: ReadonlyArray<ReferralSubTab> = [
  { label: 'Quản lý chương trình', menuId: 'program_management' },
  { label: 'Quản lý nhóm người dùng', menuId: 'user_group_management' },
];

export type ProgramSubKey = (typeof PROGRAM_SUB_TABS)[number]['menuId'];

const APPLIED_PROGRAM_FILTER_OPTIONS = [
  { value: '', label: 'All' },
  { value: 'YES', label: 'Có' },
  { value: 'NO', label: 'Không' },
];

export function ProgramArea({
  activeKey,
  onSubChange,
}: {
  activeKey: ProgramSubKey;
  onSubChange: (key: ProgramSubKey) => void;
}) {
  const [programs, setPrograms] = useState<ReferralProgram[]>(REFERRAL_PROGRAMS);
  const [groups, setGroups] = useState<ReferralUserGroup[]>(REFERRAL_USER_GROUPS);
  const [appliedFilter, setAppliedFilter] = useState('');
  const [detail, setDetail] = useState<ReferralProgram | null>(null);
  const [ending, setEnding] = useState<ReferralProgram | null>(null);
  const [deleting, setDeleting] = useState<ReferralProgram | null>(null);
  const [deletingGroup, setDeletingGroup] = useState<ReferralUserGroup | null>(null);
  const loading = useMockLatency([activeKey]);

  const activeTab = (PROGRAM_SUB_TABS.find((t) => t.menuId === activeKey) ?? PROGRAM_SUB_TABS[0]).menuId as ProgramSubKey;

  const groupRows = useMemo(
    () =>
      groups.filter((g) => {
        if (appliedFilter === 'YES') {
          return Boolean(g.appliedProgram);
        }
        if (appliedFilter === 'NO') {
          return !g.appliedProgram;
        }
        return true;
      }),
    [groups, appliedFilter],
  );

  const endProgramEarly = () => {
    if (!ending) {
      return;
    }
    setPrograms((prev) =>
      prev.map((p) =>
        p.id === ending.id
          ? {
              ...p,
              status: 'EARLY_ENDED',
              lastModifiedAt: new Date().toISOString(),
              lastModifiedBy: 'Admin Referral',
            }
          : p,
      ),
    );
    setEnding(null);
  };

  const deleteProgram = () => {
    if (!deleting) {
      return;
    }
    setPrograms((prev) => prev.filter((p) => p.id !== deleting.id));
    setDeleting(null);
  };

  const deleteGroup = () => {
    if (!deletingGroup) {
      return;
    }
    setGroups((prev) => prev.filter((g) => g.id !== deletingGroup.id));
    setDeletingGroup(null);
  };

  const programColumns: Array<TableColumn<ReferralProgram>> = [
    {
      key: 'name',
      title: 'tên chương trình',
      render: (p) => <CellProgramName name={p.name} status={p.status} />,
    },
    {
      key: 'type',
      title: 'Loại chương trình / áp dụng cho',
      render: (p) => <CellProgramType type={p.type} specialGroupName={p.specialGroupName} />,
    },
    {
      key: 'period',
      title: 'thời gian diễn ra',
      render: (p) => <CellDuration from={p.period.from} to={p.period.to} />,
    },
    { key: 'discount', title: 'giảm giá', render: (p) => <CellMoney amount={p.discountAmount} /> },
    { key: 'reward', title: 'tiền thưởng', render: (p) => <CellMoney amount={p.rewardAmount} /> },
    {
      key: 'eligible',
      title: 'thời gian chờ trả thưởng',
      render: (p) => <CellDayCount totalDays={p.eligibleDay} />,
    },
    {
      key: 'code-expired',
      title: 'HSD của mã cá nhân',
      render: (p) => <CellDayCount totalDays={p.personalCodeExpiredDay} />,
    },
    {
      key: 'issued',
      title: 'mã cá nhân phát hành',
      render: (p) => <span className="rfo-cell-primary">{formatThousand(p.totalPersonalCodeIssued)}</span>,
    },
    {
      key: 'created-codes',
      title: 'mã cá nhân user đã tạo',
      render: (p) => <span className="rfo-cell-primary">{formatThousand(p.totalPersonalCodeCreated)}</span>,
    },
    {
      key: 'paid',
      title: 'mã cá nhân đã trả thưởng',
      render: (p) => <span className="rfo-cell-primary">{formatThousand(p.totalPersonalCodePaid)}</span>,
    },
    {
      key: 'general-paid',
      title: 'mã chung đã trả thưởng',
      render: (p) => <span className="rfo-cell-primary">{formatThousand(p.totalGeneralCodePaid)}</span>,
    },
    {
      key: 'created-at',
      title: 'ngày tạo chương trình',
      render: (p) => <CellDateModified date={p.createdAt} author={p.createdBy} />,
    },
    {
      key: 'last-modified',
      title: 'last modified',
      render: (p) => <CellDateModified date={p.lastModifiedAt} author={p.lastModifiedBy} />,
    },
    {
      key: 'actions',
      title: '',
      render: (p) => (
        <span className="rfo-row-actions">
          <ViewLink text="Xem chi tiết" ariaLabel={`Xem chi tiết ${p.name}`} onClick={() => setDetail(p)} />
          {p.status === 'UPCOMING' && (
            <ViewLink text="Xóa" ariaLabel={`Xóa ${p.name}`} onClick={() => setDeleting(p)} />
          )}
          {p.status === 'ONGOING' && (
            <ViewLink text="Kết thúc sớm" ariaLabel={`Kết thúc sớm ${p.name}`} onClick={() => setEnding(p)} />
          )}
        </span>
      ),
    },
  ];

  const groupColumns: Array<TableColumn<ReferralUserGroup>> = [
    {
      key: 'name',
      title: 'tên nhóm',
      render: (g) => <CellGroupName name={g.name} userCount={g.totalUser} />,
    },
    {
      key: 'applied',
      title: 'chương trình đặc biệt đang áp dụng',
      render: (g) => (
        <span className="rfo-cell-primary">{g.appliedProgram ?? '-'}</span>
      ),
    },
    {
      key: 'created-at',
      title: 'ngày tạo',
      render: (g) => <CellDateModified date={g.createdAt} author={g.createdBy} />,
    },
    {
      key: 'last-modified',
      title: 'last modified',
      render: (g) => <CellDateModified date={g.lastModifiedAt} author={g.lastModifiedBy} />,
    },
    {
      key: 'actions',
      title: '',
      render: (g) => (
        <ViewLink text="Xóa" ariaLabel={`Xóa nhóm ${g.name}`} onClick={() => setDeletingGroup(g)} />
      ),
    },
  ];

  return (
    <div data-testid="referral-program-area" className="rfo-area">
      <SubTabBar
        tabs={PROGRAM_SUB_TABS}
        activeKey={activeTab}
        onChange={(key) => onSubChange(key as ProgramSubKey)}
        ariaLabel="Chương trình giới thiệu"
      />
      {activeTab === 'program_management' ? (
        <StandardTable<ReferralProgram>
          columns={programColumns}
          dataSource={programs}
          rowKey="id"
          loading={loading}
          searchPlaceholder="Tìm theo tên chương trình"
          searchFields={(p) => [p.name]}
          topRightActions={
            <button type="button" className="rfo-btn-primary" disabled title="Form tạo chương trình — route detail doltech, không port">
              Tạo chương trình
            </button>
          }
          emptyMessage="Không có chương trình nào khớp bộ lọc"
        />
      ) : (
        <StandardTable<ReferralUserGroup>
          columns={groupColumns}
          dataSource={groupRows}
          rowKey="id"
          loading={loading}
          searchPlaceholder="Tìm theo tên nhóm, tên người dùng"
          searchFields={(g) => [g.name, g.appliedProgram ?? '']}
          topFilters={[
            {
              key: 'applied',
              ariaLabel: 'Lọc Chương trình áp dụng',
              options: APPLIED_PROGRAM_FILTER_OPTIONS,
              value: appliedFilter,
              onChange: setAppliedFilter,
            },
          ]}
          topRightActions={
            <button type="button" className="rfo-btn-primary" disabled title="Form tạo nhóm — route detail doltech, không port">
              Tạo nhóm
            </button>
          }
          emptyMessage="Không có nhóm người dùng nào khớp bộ lọc"
        />
      )}
      <p className="rfo-footer-count" style={{ margin: 0 }}>
        {activeTab === 'program_management'
          ? `${programs.length} chương trình`
          : `${groupRows.length} nhóm`}
      </p>

      {/* Xem chi tiết — route detail [programId] doltech → Drawer Descriptions stand-in */}
      <Drawer open={detail !== null} onClose={() => setDetail(null)} title={detail?.name ?? ''} width={560}>
        {detail && (
          <div className="rfo-program-detail">
            <Descriptions
              items={[
                { label: 'Trạng thái', children: detail.status },
                { label: 'Loại chương trình', children: detail.specialGroupName ?? detail.type },
                {
                  label: 'Thời gian diễn ra',
                  children: `${formatDateTime2(detail.period.from)} → ${formatDateTime2(detail.period.to)}`,
                },
                { label: 'Giảm giá', children: `${formatThousand(detail.discountAmount)}đ` },
                { label: 'Tiền thưởng', children: `${formatThousand(detail.rewardAmount)}đ` },
                { label: 'Thời gian chờ trả thưởng', children: `${detail.eligibleDay} ngày` },
                { label: 'HSD của mã cá nhân', children: `${detail.personalCodeExpiredDay} ngày` },
                { label: 'Mã cá nhân phát hành', children: formatThousand(detail.totalPersonalCodeIssued) },
                { label: 'Mã cá nhân user đã tạo', children: formatThousand(detail.totalPersonalCodeCreated) },
                { label: 'Mã cá nhân đã trả thưởng', children: formatThousand(detail.totalPersonalCodePaid) },
                { label: 'Mã chung đã trả thưởng', children: formatThousand(detail.totalGeneralCodePaid) },
              ]}
            />
          </div>
        )}
      </Drawer>

      {/* Modal confirm — Kết thúc sớm / Xóa chương trình / Xóa nhóm (ConfirmGeneral) */}
      <Modal
        open={ending !== null || deleting !== null || deletingGroup !== null}
        onCancel={() => {
          setEnding(null);
          setDeleting(null);
          setDeletingGroup(null);
        }}
        title={ending ? 'Kết thúc sớm chương trình' : deleting ? 'Xóa chương trình' : 'Xóa nhóm người dùng'}
        footer={
          <div className="rfo-modal-actions">
            <button
              type="button"
              className="rfo-btn-secondary"
              onClick={() => {
                setEnding(null);
                setDeleting(null);
                setDeletingGroup(null);
              }}
            >
              Huỷ
            </button>
            <button
              type="button"
              className={deleting || deletingGroup ? 'rfo-btn-danger' : 'rfo-btn-primary'}
              onClick={() => {
                if (ending) {
                  endProgramEarly();
                } else if (deleting) {
                  deleteProgram();
                } else if (deletingGroup) {
                  deleteGroup();
                }
              }}
            >
              {deleting || deletingGroup ? 'Xóa' : 'Kết thúc sớm'}
            </button>
          </div>
        }
      >
        <p className="rfo-modal-desc" style={{ margin: 0 }}>
          {ending &&
            `Chương trình "${ending.name}" sẽ kết thúc sớm — mã đang phát hành ngừng áp dụng. Bạn có chắc?`}
          {deleting &&
            `Chương trình "${deleting.name}" sắp diễn ra sẽ bị xóa vĩnh viễn. Bạn có chắc muốn xóa?`}
          {deletingGroup &&
            `Nhóm "${deletingGroup.name}" (${deletingGroup.totalUser} người dùng) sẽ bị xóa. Bạn có chắc muốn xóa?`}
        </p>
      </Modal>
    </div>
  );
}

export const PROGRAM_AREA_CSS = `
.rfo-program-detail { display: grid; gap: 12px; }
.rfo-btn-primary:disabled { opacity: 0.5; cursor: default; }
`;

export const PROGRAM_TABS_CSS = `${SUB_TABS_CSS}\n${PROGRAM_AREA_CSS}\n${REFERRAL_CELLS_CSS}`;
