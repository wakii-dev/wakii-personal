// Manage by company — mock data port 1:1 doltech entrance-test-v2
// (pages/manage-by-company/[company]/{overall,all-tests}: quản lý bài test theo
// công ty đối tác — CompanyEnum + COMPANY_CONTENT libs/utils constants.ts).
// Overall stats mirror OverallSummarizeComponent (same shape cs-ops-entrance-test.ts —
// tổng chờ chấm / mới nộp hôm qua / đang chấm / bị system gỡ / time trả bài TB + kỳ trước
// để tính trend %). Wakii chưa có service — mock tĩnh theo company.
export type MarkingCompany = 'DOL_ENGLISH' | 'UEF';

/** COMPANY_CONTENT port verbatim. */
export const MARKING_COMPANIES: ReadonlyArray<{ label: string; value: MarkingCompany }> = [
  { label: 'DOL English', value: 'DOL_ENGLISH' },
  { label: 'UEF', value: 'UEF' },
];

export function companyLabel(company: MarkingCompany): string {
  return MARKING_COMPANIES.find((c) => c.value === company)?.label ?? company;
}

export interface MarkingCompanyOverall {
  totalWaitingForMark: number;
  totalSubmittedYesterday: number;
  totalInMarkingTest: number;
  totalTakenBySystem: number;
  averageTimeFinishTest: number;
  averageTimeFinishTestBefore: number;
}

export const COMPANY_OVERALL: Record<MarkingCompany, MarkingCompanyOverall> = {
  DOL_ENGLISH: {
    totalWaitingForMark: 18,
    totalSubmittedYesterday: 6,
    totalInMarkingTest: 5,
    totalTakenBySystem: 2,
    averageTimeFinishTest: 26 * 3600 + 24 * 60,
    averageTimeFinishTestBefore: 31 * 3600 + 40 * 60,
  },
  UEF: {
    totalWaitingForMark: 7,
    totalSubmittedYesterday: 2,
    totalInMarkingTest: 3,
    totalTakenBySystem: 0,
    averageTimeFinishTest: 19 * 3600 + 45 * 60,
    averageTimeFinishTestBefore: 17 * 3600 + 10 * 60,
  },
};

/** Tất cả bài test theo company (EntranceAllTestsPage) — contact/company + status. */
export interface CompanyTestRow {
  id: string;
  contactName: string;
  contactId: string;
  companyName: MarkingCompany;
  testName: string;
  program: 'IELTS' | 'TOEIC' | 'SAT';
  level: string;
  durationInSeconds: number;
  mode: 'ONLINE' | 'OFFLINE';
  status: string;
  statusLabel: string;
  inChargeName?: string;
}

const DOL_TEST_ROWS: CompanyTestRow[] = [
  {
    id: 'ct-dol-01',
    contactName: 'Nguyễn Văn An',
    contactId: 'CT-10231',
    companyName: 'DOL_ENGLISH',
    testName: 'Entrance Test IELTS 5.0-6.5 — Full 4 skills',
    program: 'IELTS',
    level: 'IELTS 5.0 - 6.5',
    durationInSeconds: 5400,
    mode: 'ONLINE',
    status: 'SUBMITTED',
    statusLabel: 'Chờ chấm',
    inChargeName: 'EC Minh Thư',
  },
  {
    id: 'ct-dol-02',
    contactName: 'Đỗ Thanh Trúc',
    contactId: 'CT-10301',
    companyName: 'DOL_ENGLISH',
    testName: 'Entrance Test IELTS 5.0-6.5 — Full 4 skills',
    program: 'IELTS',
    level: 'IELTS 5.0 - 6.5',
    durationInSeconds: 5400,
    mode: 'ONLINE',
    status: 'IN_MARKING',
    statusLabel: 'Đang chấm',
    inChargeName: 'EC Minh Thư',
  },
  {
    id: 'ct-dol-03',
    contactName: 'Phạm Thị D',
    contactId: 'CT-10234',
    companyName: 'DOL_ENGLISH',
    testName: 'SAT Diagnostic Test — Full Test',
    program: 'SAT',
    level: 'SAT Foundation',
    durationInSeconds: 8040,
    mode: 'ONLINE',
    status: 'TAKEN_BY_SYSTEM',
    statusLabel: 'Bị system gỡ',
    inChargeName: 'EC Thanh Trúc',
  },
  {
    id: 'ct-dol-04',
    contactName: 'Hoàng Thị Khanh',
    contactId: 'CT-10401',
    companyName: 'DOL_ENGLISH',
    testName: 'Entrance Test IELTS 5.0-6.5 — Full 4 skills',
    program: 'IELTS',
    level: 'IELTS 5.0 - 6.5',
    durationInSeconds: 5400,
    mode: 'ONLINE',
    status: 'CS_SENT_TO_STUDENT',
    statusLabel: 'Đã trả đúng hạn',
    inChargeName: 'EC Minh Thư',
  },
];

const UEF_TEST_ROWS: CompanyTestRow[] = [
  {
    id: 'ct-uef-01',
    contactName: 'Lê Văn C',
    contactId: 'CT-10233',
    companyName: 'UEF',
    testName: 'UEF Placement Test — Full 4 skills',
    program: 'IELTS',
    level: 'IELTS 5.0 - 6.5',
    durationInSeconds: 5400,
    mode: 'OFFLINE',
    status: 'SUBMITTED',
    statusLabel: 'Chờ chấm',
    inChargeName: 'EC Minh Thư',
  },
  {
    id: 'ct-uef-02',
    contactName: 'Vũ Ngọc Mai',
    contactId: 'CT-10302',
    companyName: 'UEF',
    testName: 'UEF Placement Test — Writing only',
    program: 'TOEIC',
    level: 'TOEIC 350 - 500',
    durationInSeconds: 2700,
    mode: 'OFFLINE',
    status: 'IN_MARKING',
    statusLabel: 'Đang chấm',
    inChargeName: 'EC Thanh Trúc',
  },
  {
    id: 'ct-uef-03',
    contactName: 'Ngô Quang Huy',
    contactId: 'CT-10403',
    companyName: 'UEF',
    testName: 'UEF Placement Test — Full 4 skills',
    program: 'IELTS',
    level: 'IELTS 5.0 - 6.5',
    durationInSeconds: 5400,
    mode: 'OFFLINE',
    status: 'CS_PLAN_TO_SEND_TO_STUDENT',
    statusLabel: 'Hẹn trả lại',
    inChargeName: 'EC Minh Thư',
  },
];

export const COMPANY_TEST_ROWS: Record<MarkingCompany, CompanyTestRow[]> = {
  DOL_ENGLISH: DOL_TEST_ROWS,
  UEF: UEF_TEST_ROWS,
};
