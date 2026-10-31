// Tab 'Manage by company' — port 1:1 doltech entrance-test-v2 pages/manage-by-company/
// [company]/{overall,all-tests}: quản lý bài test theo công ty đối tác.
//   overall/index.tsx → khối 'THỐNG KÊ' (OverallSummarizeComponent scoped company —
//     tổng chờ chấm / mới nộp hôm qua / đang chấm / bị system gỡ + time trả bài TB trend %)
//   all-tests/index.tsx → bảng 'Tất cả bài test' scoped company (EntranceAllTestsPage —
//     Contact name · Contact ID · Từ · Test info · Status · EC in charge).
// Company switch = Select (route param [company] doltech — wakii state nội bộ).
import { useMemo, useState } from 'react';
import { Icon, Select, type TableColumn } from '@wakii/ui-kit';
import { colorsV2 } from '@wakii/fe-shared/dol-theme';
import { getPercentChange } from '../cs-ops/EntranceTestDashboardTab.js';
import { secondsToHm } from '../assignment/utils.js';
import {
  COMPANY_OVERALL,
  COMPANY_TEST_ROWS,
  MARKING_COMPANIES,
  type CompanyTestRow,
  type MarkingCompany,
} from '../../data/marking-company.js';
import { StandardTable, useMockLatency, type TopFilter } from '../assignment/StandardTable.js';
import { CellCompany, CellTestInfo, MARKING_CELLS_CSS } from './cells.js';
import type { EntranceMarkingRow } from '../../data/marking-entrance.js';

export interface ManageByCompanyTabProps {
  /** Company ban đầu (doltech route param [company]) — default DOL_ENGLISH. */
  initialCompany?: MarkingCompany;
  /** Overrides cho test/standalone. */
  overall?: Record<MarkingCompany, (typeof COMPANY_OVERALL)[MarkingCompany]>;
  testRows?: Record<MarkingCompany, CompanyTestRow[]>;
}

export function ManageByCompanyTab({
  initialCompany = 'DOL_ENGLISH',
  overall = COMPANY_OVERALL,
  testRows = COMPANY_TEST_ROWS,
}: ManageByCompanyTabProps) {
  const [company, setCompany] = useState<MarkingCompany>(initialCompany);
  const [program, setProgram] = useState('');
  const loading = useMockLatency([company, program]);
  const stats = overall[company];
  const percentage = getPercentChange(stats.averageTimeFinishTestBefore, stats.averageTimeFinishTest);
  const trendText = percentage === 0 ? '0%' : `${percentage > 0 ? '+' : '-'}${Math.abs(percentage)}%`;

  const rows = useMemo(
    () => testRows[company].filter((r) => !program || r.program === program),
    [testRows, company, program],
  );

  const filters: TopFilter[] = [
    {
      key: 'program',
      ariaLabel: 'Lọc Program',
      options: [
        { label: 'All', value: '' },
        { label: 'IELTS', value: 'IELTS' },
        { label: 'TOEIC', value: 'TOEIC' },
        { label: 'SAT', value: 'SAT' },
      ],
      value: program,
      onChange: setProgram,
    },
  ];

  const columns: Array<TableColumn<CompanyTestRow>> = [
    { key: 'contact', title: 'Contact name', render: (r) => <span className="mk-cell-primary">{r.contactName}</span> },
    { key: 'contactId', title: 'Contact ID', render: (r) => <span className="mk-cell-sub">{r.contactId}</span> },
    { key: 'company', title: 'Từ', render: (r) => <CellCompany company={r.companyName} /> },
    { key: 'test', title: 'Test info', render: (r) => <CellTestInfo row={companyRowAdapter(r)} /> },
    {
      key: 'status',
      title: 'Status',
      render: (r) => (
        <span className="mk-cell-primary">
          <span
            aria-hidden
            className="mk-dot lg"
            style={{ background: companyStatusColor(r.status) }}
          />
          <span style={{ color: companyStatusColor(r.status) }}>{r.statusLabel}</span>
        </span>
      ),
    },
    { key: 'ec', title: 'EC in charge', render: (r) => <span className="mk-cell-sub">{r.inChargeName ?? '-'}</span> },
  ];

  return (
    <div className="mk-company" data-testid="marking-tab-manage-by-company">
      <div className="mk-company-head">
        <label className="mk-company-label" htmlFor="mk-company-select">
          Công ty
        </label>
        <Select
          ariaLabel="Chọn công ty đối tác"
          options={MARKING_COMPANIES.map((c) => ({ ...c }))}
          value={company}
          onChange={(value) => setCompany(value as MarkingCompany)}
        />
      </div>

      <span className="mk-section-title">THỐNG KÊ</span>
      <div className="mk-columns-2" role="group" aria-label={`Thống kê ${company}`}>
        <StatBox title="Tổng số bài chờ chấm" bigText={String(stats.totalWaitingForMark)} />
        <StatBox title="Tổng số bài mới nộp hôm qua" bigText={String(stats.totalSubmittedYesterday)} />
      </div>
      <div className="mk-columns-2">
        <StatBox title="Tổng số bài đang chấm" bigText={String(stats.totalInMarkingTest)} />
        <StatBox title="Tổng số bài bị hệ thống gỡ" bigText={String(stats.totalTakenBySystem)} />
      </div>
      <div className="mk-columns-1">
        <div className="mk-stat-box">
          <span className="mk-stat-title">Thời gian trả bài trung bình</span>
          <span className="mk-stat-info">
            <span className="mk-stat-big accent">{secondsToHm(stats.averageTimeFinishTest)}</span>
            <span className={`mk-stat-percentage ${percentage >= 0 ? 'up' : 'down'}`}>
              {trendText}
              <span aria-hidden className="mk-stat-trend-icon">
                <Icon name={percentage >= 0 ? 'arrow-up' : 'arrow-down'} size={14} />
              </span>
            </span>
          </span>
          <span className="mk-stat-footer">Last 7 days</span>
        </div>
      </div>

      <span className="mk-section-title">TẤT CẢ BÀI TEST</span>
      <StandardTable<CompanyTestRow>
        columns={columns}
        dataSource={rows}
        rowKey="id"
        loading={loading}
        searchPlaceholder="Search by name, email, ID, phone"
        searchFields={(r) => [r.contactName, r.contactId, r.testName]}
        topFilters={filters}
        emptyMessage={`Không có bài test nào của ${company} khớp bộ lọc`}
      />
    </div>
  );
}

function StatBox({ title, bigText }: { title: string; bigText: string }) {
  return (
    <div className="mk-stat-box">
      <span className="mk-stat-title">{title}</span>
      <span className="mk-stat-big">{bigText}</span>
    </div>
  );
}

/** companyStatusColor — map status → colorsV2 (CellStatus vocabulary). */
function companyStatusColor(status: string): string {
  switch (status) {
    case 'SUBMITTED':
      return colorsV2.blue100;
    case 'IN_MARKING':
      return colorsV2.blue100;
    case 'TAKEN_BY_SYSTEM':
      return colorsV2.red100;
    case 'CS_SENT_TO_STUDENT':
      return colorsV2.green100;
    case 'CS_SENT_TO_STUDENT_LATE':
      return colorsV2.red100;
    default:
      return colorsV2.yellow100;
  }
}

/** CompanyTestRow → shape EntranceMarkingRow tối thiểu để tái dùng CellTestInfo. */
function companyRowAdapter(r: CompanyTestRow): EntranceMarkingRow {
  return {
    id: r.id,
    contact: { contactId: r.contactId, firstName: r.contactName, lastName: '', email: '' },
    company: r.companyName,
    entranceTest: {
      name: r.testName,
      program: r.program,
      level: r.level,
      durationInSeconds: r.durationInSeconds,
    },
    mode: r.mode,
    status: 'SUBMITTED',
    createdAt: '',
    dueDate: undefined,
    progress: { totalSkill: 0, submittedSkillCount: 0 },
    parts: [],
  };
}

export const MANAGE_COMPANY_TAB_CSS = `
${MARKING_CELLS_CSS}
.mk-company { display: grid; gap: 24px; grid-auto-rows: max-content; min-width: 0; }
.mk-company-head { display: flex; align-items: center; gap: 12px; }
.mk-company-label { font-size: 14px; line-height: 20px; font-weight: 500; color: ${colorsV2.black100}; }
.mk-section-title { font-size: 16px; line-height: 24px; font-weight: 600; color: ${colorsV2.gray180}; }
.mk-columns-1 { display: grid; grid-template-columns: 1fr; gap: 24px; }
.mk-columns-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 24px; }
.mk-stat-box { background: ${colorsV2.white100}; padding: 18px 20px; border-radius: 12px; display: grid; gap: 6px; }
.mk-stat-title { font-size: 14px; line-height: 20px; color: ${colorsV2.gray120}; }
.mk-stat-big { font-size: 24px; line-height: 32px; font-weight: 600; color: ${colorsV2.gray180}; }
.mk-stat-big.accent { color: ${colorsV2.red100}; }
.mk-stat-info { display: flex; align-items: baseline; gap: 8px; }
.mk-stat-percentage { font-size: 14px; line-height: 20px; font-weight: 500; display: inline-flex; align-items: center; gap: 4px; }
.mk-stat-percentage.up { color: ${colorsV2.red100}; }
.mk-stat-percentage.down { color: ${colorsV2.green100}; }
.mk-stat-trend-icon { line-height: 0; display: inline-flex; }
.mk-stat-footer { font-size: 14px; line-height: 20px; color: ${colorsV2.gray120}; font-style: italic; }
`;
