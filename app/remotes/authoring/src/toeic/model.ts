// model — shape đề TOEIC cho data-entry (mirror payload doltech toeic-apis) + cấu hình
// 5 mode authoring (?mode=toeic-full|toeic-reading|toeic-listening|toeic-practice|toeic-mini).
// Step names lấy 1:1 từ step-factory doltech (full-test / listening-full / reading-full /
// listening-practice / reading-practice).
import type {
  PublishedForTypeEnum,
  StatusTypeEnum,
  ToeicPartTypeEnum,
  ToeicTestTypeEnum,
} from './constants';

/** Một câu TOEIC — options A-D + correctOptions (data-entry giữ đáp án để preview/edit). */
export interface ToeicQuestion {
  id: string;
  /** Số thứ tự trong đề (ToeicStartQuestionNumber — part 1 bắt đầu 1, part 5 bắt đầu 101…). */
  number: number;
  content: string;
  options: Array<{ key: string; content: string }>;
  correctOptions: string[];
  explanation?: string;
  /** Part 5/6 — kiến thức ôn (ToeicKnowledgeCodeEnum). */
  knowledgeCode?: string;
}

/** Nhóm câu trong 1 part (part 3/4: conversation/short-talk 2-4 câu; part 6/7: passage). */
export interface ToeicQuestionGroup {
  id: string;
  partType: ToeicPartTypeEnum;
  /** Tiêu đề nhóm — "Questions 32-34 refer to the following conversation." */
  title: string;
  /** Passage (part 6/7) — template DEFAULT/MAIL/WEB/CHAT (ToeicPassageTemplateEnum). */
  passage?: {
    template?: string;
    title?: string;
    body?: string;
    headerContent?: { to?: string; from?: string; date?: string };
  };
  /** Audio script (part 1-4) — highlight theo câu (doltech TranscriptHighLightItem). */
  audioScript?: string;
  questions: ToeicQuestion[];
}

export interface ToeicPart {
  id: string;
  partType: ToeicPartTypeEnum;
  partName: string;
  directions?: string;
  totalQuestions: number;
  groups: ToeicQuestionGroup[];
}

/** Record đề — mirror row listing doltech (testName/examSource/totalQuestion/testDuration/…). */
export interface ToeicTestRecord {
  id: string;
  testId: string;
  testName: string;
  testType: ToeicTestTypeEnum;
  levelCode?: string;
  examSource?: string;
  cover?: string;
  /** "Full test 2 skills" / "Listening full test" / "Reading full test" / "Practice" … */
  typeLabel: string;
  partType?: ToeicPartTypeEnum | null;
  directions?: string;
  totalQuestion: number;
  /** ms — listing render `testDuration / 1000 / 60` phút (CellQuestionAndMinutes). */
  testDuration: number;
  documentStatus: StatusTypeEnum;
  publishFor: PublishedForTypeEnum | null;
  usedCount: number;
  createdBy?: string;
  createdAt?: string;
  lastModifiedAt?: string;
  mini?: boolean;
  parts: ToeicPart[];
  /** FULL_TEST — 2 đề con (order 1 listening, order 2 reading — getToeicTestByOrder). */
  contentIds?: Array<string | null>;
}

/** Envelope trang — mirror `getToeicListing` { content, page: {totalPages, totalElements} }. */
export interface ToeicListingPage {
  content: ToeicTestRecord[];
  page: { totalPages: number; totalElements: number };
}

/** 5 mode authoring TOEIC — query ?mode= (route/query pattern có sẵn của remote). */
export const TOEIC_MODES = [
  'toeic-full',
  'toeic-reading',
  'toeic-listening',
  'toeic-practice',
  'toeic-mini',
] as const;
export type ToeicMode = (typeof TOEIC_MODES)[number];

export interface ToeicModeConfig {
  mode: ToeicMode;
  /** Nhãn menu mode (việt hoá hiển thị — doltech menu PageLayout "Toeic full test"…). */
  menuLabel: string;
  typeId: ToeicTestTypeEnum;
  /** testType đưa vào filter listing — practice/mini gộp 2 skill nên để ''. */
  listingTestType: string;
  typeLabel: string;
  /** totalTest = số đề con phải chọn ở step Select part (doltech totalTest=2 cho FULL_TEST). */
  totalTest: number;
  /** Tên bước — 1:1 step-factory doltech. */
  steps: string[];
  mini: boolean;
  /** Placeholder Test name — FormGroupBasicInfoFullTestToeic switch(typeId). */
  testNamePlaceholder: string;
}

const FULL_STEPS = ['Basic info', 'Select part', 'Publish for'] as const;

export const TOEIC_MODE_CONFIG: Record<ToeicMode, ToeicModeConfig> = {
  'toeic-full': {
    mode: 'toeic-full',
    menuLabel: 'Toeic full test',
    typeId: 'FULL_TEST',
    listingTestType: 'FULL_TEST',
    typeLabel: 'Full test 2 skills',
    totalTest: 2,
    steps: [...FULL_STEPS],
    mini: false,
    testNamePlaceholder: 'E.g. TOEIC 350 - Full test 2 skills - 01.2023',
  },
  'toeic-reading': {
    mode: 'toeic-reading',
    menuLabel: 'Toeic reading full test',
    typeId: 'FULL_READING',
    listingTestType: 'FULL_READING',
    typeLabel: 'Reading full test',
    totalTest: 3,
    steps: [...FULL_STEPS],
    mini: false,
    testNamePlaceholder: 'E.g. TOEIC 350 - Reading full test - 01.2023',
  },
  'toeic-listening': {
    mode: 'toeic-listening',
    menuLabel: 'Toeic listening full test',
    typeId: 'FULL_LISTENING',
    listingTestType: 'FULL_LISTENING',
    typeLabel: 'Listening full test',
    totalTest: 4,
    steps: [...FULL_STEPS],
    mini: false,
    testNamePlaceholder: 'E.g. TOEIC 350 - Listening full test - 01.2023',
  },
  'toeic-practice': {
    mode: 'toeic-practice',
    menuLabel: 'Toeic practice test',
    typeId: 'LISTENING',
    listingTestType: '',
    typeLabel: 'Practice test',
    totalTest: 1,
    // 1:1 toeicListeningSteps doltech (listening-practice/step-factory.ts)
    steps: ['Basic info', 'Transcript', 'Upload list question', 'Create question', 'Preview', 'Publish for'],
    mini: false,
    testNamePlaceholder: 'E.g. TOEIC 350 - Listening part 1 - 01.2023',
  },
  'toeic-mini': {
    mode: 'toeic-mini',
    menuLabel: 'Toeic mini test',
    typeId: 'LISTENING',
    listingTestType: '',
    typeLabel: 'Mini test',
    totalTest: 1,
    steps: ['Basic info', 'Transcript', 'Upload list question', 'Create question', 'Preview', 'Publish for'],
    mini: true,
    testNamePlaceholder: 'E.g. TOEIC 350 - Mini test part 1 - 01.2023',
  },
};

export function isToeicMode(value: string | null | undefined): value is ToeicMode {
  return (TOEIC_MODES as readonly string[]).includes(value ?? '');
}

/** Đọc đề con theo order (doltech getToeicTestByOrder — itemPart1..4). */
export function getToeicTestByOrder(ids: Array<string | null>, order: number): string | null {
  return ids[order - 1] ?? null;
}
