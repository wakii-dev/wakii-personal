// sheet-model — kiosk public sheets (WEAVER port doltech
// apps/lms-student/pages/sheet/{toeic,sat,final-test}). Spec flow: login →
// public start → doing → result; offline-input = nhập điểm giấy.
//  - login doltech là Google sign-in (FinalTestCourseSheetLoginPage/LoginSATTest);
//    kiosk wakii dùng TEST CODE theo contract HOI-11 (máy chung, không user menu).
//  - closedAt port getCourseSheetFinalTestGeneralInfo → ExpiredFinalTestPage.
//  - offline-input port SubmitOnlineFinalTestIELTS viewMode="student-input",
//    thu gọn về nhập điểm giấy per part (TOEIC L/R, SAT R/W+M, final-test per
//    skill) thay answer-sheet per question + upload ảnh (doltech đầy đủ).
//
// Data: FIXTURE-first với live-first hook — hợp đồng tương lai
//   GET /api/exams/v1/public/sheet/:type/:id → SheetInfo   (chưa có trong
//   contracts/openapi/exams.yaml — TODO thêm khi exams-svc hỗ trợ public sheet)
// Vòng doing tái dùng contract exams.yaml sẵn có: fetchForm + submitAttempt.
import { useQuery } from '@tanstack/react-query';
import type { SectionSkill } from '../../components/exam/examModel';
import type { PartSummary } from '../../components/exam-flow/useExamFlow';
import { SKILL_DISPLAY } from '../../components/exam-flow/useExamFlow';
import {
  examsApi,
  fetchAttempt,
  fetchForm,
  type ExamAttempt,
  type ExamForm,
  type ExamQuestion,
} from '../../exam-api';

// ── Sheet type ───────────────────────────────────────────────────────────────

export type SheetType = 'toeic' | 'sat' | 'final-test';

export const SHEET_TYPES: readonly SheetType[] = ['toeic', 'sat', 'final-test'];

export function isSheetType(value: unknown): value is SheetType {
  return typeof value === 'string' && (SHEET_TYPES as string[]).includes(value);
}

// ── Flow state machine (kiosk) ───────────────────────────────────────────────

/** Màn của kiosk flow — port cấu trúc URL sheet doltech:
 * LOGIN (/login) → START (/public/:id start) → DOING (runner) → RESULT
 * (/public/:userFinalTestId/result). OFFLINE_INPUT (/offline-input) là nhánh
 * nhập điểm giấy từ màn login; OFFLINE_SUBMITTED/EXPIRED là terminal. */
export type SheetKioskFlowState =
  | 'LOGIN'
  | 'START'
  | 'DOING'
  | 'RESULT'
  | 'OFFLINE_INPUT'
  | 'OFFLINE_SUBMITTED'
  | 'EXPIRED';

/**
 * Edge UI được phép — happy path login→start→doing→result; nhánh giấy
 * login→offline-input→submitted; EXPIRED là guard force (closedAt) không phải
 * edge người dùng. RESULT/OFFLINE_SUBMITTED/EXPIRED terminal — kiosk reset về
 * LOGIN cho học viên tiếp theo qua resetFlow (force, không qua bảng này).
 */
export const SHEET_KIOSK_TRANSITIONS: Record<SheetKioskFlowState, readonly SheetKioskFlowState[]> = {
  LOGIN: ['START', 'OFFLINE_INPUT', 'EXPIRED'],
  START: ['DOING', 'EXPIRED'],
  DOING: ['RESULT'],
  RESULT: [],
  OFFLINE_INPUT: ['OFFLINE_SUBMITTED', 'LOGIN'],
  OFFLINE_SUBMITTED: [],
  EXPIRED: [],
};

export function isSheetKioskState(value: unknown): value is SheetKioskFlowState {
  return (
    typeof value === 'string' &&
    Object.keys(SHEET_KIOSK_TRANSITIONS).includes(value)
  );
}

/** Transition hợp lệ? (EXPIRED/RESULT terminal; reset kiosk là force riêng) */
export function canSheetTransition(from: SheetKioskFlowState, to: SheetKioskFlowState): boolean {
  return SHEET_KIOSK_TRANSITIONS[from]?.includes(to) ?? false;
}

// ── Score parts (paper-score per type) ───────────────────────────────────────

/** Một phần điểm của đề — dùng cho offline-input (nhập điểm giấy) + config
 * intro cards. Range theo scale chính thức: TOEIC section 5–495 (tổng 990);
 * SAT section 200–800 (tổng 1600); final-test skill 0–100 (tổng 400). */
export interface SheetScorePart {
  key: string;
  label: string;
  min: number;
  max: number;
  /** Skill cho icon/màu intro card (SectionSkill của exam-flow). */
  skill: SectionSkill;
}

const PART_TOEIC_LISTENING: SheetScorePart = {
  key: 'listening',
  label: 'Listening',
  min: 5,
  max: 495,
  skill: 'listening',
};

const PART_TOEIC_READING: SheetScorePart = {
  key: 'reading',
  label: 'Reading',
  min: 5,
  max: 495,
  skill: 'reading',
};

const PART_SAT_READING_WRITING: SheetScorePart = {
  key: 'readingWriting',
  label: 'Reading & Writing',
  min: 200,
  max: 800,
  skill: 'reading',
};

const PART_SAT_MATH: SheetScorePart = {
  key: 'math',
  label: 'Math',
  min: 200,
  max: 800,
  skill: 'reading',
};

/** final-test per skill (đề fixture: reading/listening/writing/speaking). */
export function finalTestParts(skills: SectionSkill[]): SheetScorePart[] {
  return skills.map((skill) => ({
    key: skill,
    label: SKILL_DISPLAY[skill],
    min: 0,
    max: 100,
    skill,
  }));
}

// ── Sheet info (shape của contract public sheet) ─────────────────────────────

export interface SheetInfo {
  id: string;
  type: SheetType;
  title: string;
  /** Mã đề kiosk — học viên gõ ở màn login (thay Google login của doltech). */
  testCode: string;
  /** ISO — null = không giới hạn (port closedAt general-info → EXPIRED guard). */
  closedAt: string | null;
  durationSec: number;
  questionCount: number;
  parts: readonly SheetScorePart[];
  /** Tổng điểm tối đa — TOEIC 990, SAT 1600, final-test 400. */
  totalMax: number;
  /** formId contract exams.yaml — vòng doing (ExamRunner). */
  formId: string;
  /** Mock attempt id (như form.mockAttemptId — submit + poll kết quả). */
  attemptId: string;
}

/** Sheet đã đóng chưa? (port login.tsx: closedAt trước now → expired) */
export function isSheetClosed(sheet: SheetInfo, now: number = Date.now()): boolean {
  if (!sheet.closedAt) return false;
  const t = new Date(sheet.closedAt).getTime();
  return Number.isFinite(t) && t < now;
}

// ── Fixtures ─────────────────────────────────────────────────────────────────

function choice(uuid: string, key: string, text: string): ExamQuestion {
  return {
    uuid,
    type: 'QuestionTypeEnum.SINGLE_ANSWER',
    semantic: 'single-choice',
    rendererId: 'single-choice',
    scorerKind: 'exact',
    options: [
      { key, content: text },
      { key: 'b', content: `Sai — ${text}` },
    ],
  };
}

function sheetForm(
  id: string,
  title: string,
  vertical: string,
  attemptId: string,
  sections: { id: string; title: string; questions: ExamQuestion[] }[],
): ExamForm {
  return {
    id,
    title,
    vertical,
    level: 'N/A',
    durationSec: sections.length * 600,
    questionCount: sections.reduce((acc, s) => acc + s.questions.length, 0),
    mockAttemptId: attemptId,
    sections,
  };
}

const FORM_TOEIC = sheetForm(
  'form-sheet-toeic-01',
  'TOEIC Final Test — Khóa 2026A',
  'toeic',
  'attempt-sheet-toeic-01',
  [
    {
      id: 'sec-listening',
      title: 'Listening — Part 2',
      questions: [choice('t-l1', 'a', 'Đáp án đúng L1'), choice('t-l2', 'a', 'Đáp án đúng L2')],
    },
    {
      id: 'sec-reading',
      title: 'Reading — Part 5',
      questions: [choice('t-r1', 'a', 'Đáp án đúng R1'), choice('t-r2', 'a', 'Đáp án đúng R2')],
    },
  ],
);

const FORM_SAT = sheetForm(
  'form-sheet-sat-01',
  'SAT Final Test — Khóa 2026B',
  'sat',
  'attempt-sheet-sat-01',
  [
    {
      // "R&W" — tránh keyword 'writ' để ExamRunner xử countdown như section đọc
      id: 'sec-rw',
      title: 'SAT R&W — Module 1',
      questions: [choice('s-rw1', 'a', 'Đáp án đúng RW1'), choice('s-rw2', 'a', 'Đáp án đúng RW2')],
    },
    {
      id: 'sec-math',
      title: 'SAT Math — Module 2',
      questions: [choice('s-m1', 'a', 'Đáp án đúng M1'), choice('s-m2', 'a', 'Đáp án đúng M2')],
    },
  ],
);

const FORM_FINAL = sheetForm(
  'form-sheet-final-01',
  'Final Test — IELTS Foundation',
  'ielts',
  'attempt-sheet-final-01',
  [
    { id: 'sec-reading', title: 'Reading — Passage 1', questions: [choice('f-r1', 'a', 'Đáp án đúng R1')] },
    { id: 'sec-listening', title: 'Listening — Section 1', questions: [choice('f-l1', 'a', 'Đáp án đúng L1')] },
    { id: 'sec-writing', title: 'Writing — Task 1', questions: [choice('f-w1', 'a', 'Đáp án đúng W1')] },
    { id: 'sec-speaking', title: 'Speaking — Part 1', questions: [choice('f-s1', 'a', 'Đáp án đúng S1')] },
  ],
);

/** Form của sheet đã hết hạn — KioskRoute vẫn nạp (không render doing). */
const FORM_FINAL_EXPIRED = sheetForm(
  'form-sheet-final-expired',
  'Final Test — IELTS Foundation (đã đóng)',
  'ielts',
  'attempt-sheet-final-expired',
  [{ id: 'sec-reading', title: 'Reading — Passage 1', questions: [choice('e-r1', 'a', 'Đáp án đúng R1')] }],
);

/** Form theo formId — fallback cho useSheetForm khi exams-svc không trả được. */
export const FIXTURE_SHEET_FORMS: Record<string, ExamForm> = {
  [FORM_TOEIC.id]: FORM_TOEIC,
  [FORM_SAT.id]: FORM_SAT,
  [FORM_FINAL.id]: FORM_FINAL,
  [FORM_FINAL_EXPIRED.id]: FORM_FINAL_EXPIRED,
};

/** Đề kiosk theo `${type}:${id}` — fallback cho usePublicSheet. */
export const FIXTURE_SHEETS: Record<string, SheetInfo> = {
  'toeic:toeic-01': {
    id: 'toeic-01',
    type: 'toeic',
    title: 'TOEIC Final Test — Khóa 2026A',
    testCode: 'TOEIC01',
    closedAt: null,
    durationSec: 1200,
    questionCount: 4,
    parts: [PART_TOEIC_LISTENING, PART_TOEIC_READING],
    totalMax: 990,
    formId: FORM_TOEIC.id,
    attemptId: FORM_TOEIC.mockAttemptId,
  },
  'sat:sat-01': {
    id: 'sat-01',
    type: 'sat',
    title: 'SAT Final Test — Khóa 2026B',
    testCode: 'SAT01',
    closedAt: null,
    durationSec: 1200,
    questionCount: 4,
    parts: [PART_SAT_READING_WRITING, PART_SAT_MATH],
    totalMax: 1600,
    formId: FORM_SAT.id,
    attemptId: FORM_SAT.mockAttemptId,
  },
  'final-test:final-01': {
    id: 'final-01',
    type: 'final-test',
    title: 'Final Test — IELTS Foundation',
    testCode: 'FT01',
    closedAt: null,
    durationSec: 1200,
    questionCount: 4,
    parts: finalTestParts(['reading', 'listening', 'writing', 'speaking']),
    totalMax: 400,
    formId: FORM_FINAL.id,
    attemptId: FORM_FINAL.mockAttemptId,
  },
  // closedAt quá khứ — guard EXPIRED (port ExpiredFinalTestPage)
  'final-test:final-expired': {
    id: 'final-expired',
    type: 'final-test',
    title: 'Final Test — IELTS Foundation (đã đóng)',
    testCode: 'FT99',
    closedAt: '2026-01-01T00:00:00.000Z',
    durationSec: 600,
    questionCount: 1,
    parts: finalTestParts(['reading']),
    totalMax: 100,
    formId: FORM_FINAL_EXPIRED.id,
    attemptId: FORM_FINAL_EXPIRED.mockAttemptId,
  },
};

/** Attempt scored theo formId — fallback khi fetchAttempt lỗi (demo offline). */
export function fixtureSheetAttempt(formId: string): ExamAttempt {
  const form = FIXTURE_SHEET_FORMS[formId];
  const questions = form ? form.sections.flatMap((s) => s.questions) : [];
  return {
    attemptId: form?.mockAttemptId ?? 'attempt-sheet-unknown',
    formId,
    userId: 'kiosk-student',
    status: 'scored',
    submissionId: `sub-${formId}`,
    submittedAt: '2026-10-31T02:00:00.000Z',
    scoredAt: '2026-10-31T02:01:00.000Z',
    result: {
      rawScore: questions.length,
      maxScore: questions.length,
      aiPending: false,
      perQuestion: questions.map((q) => ({
        questionUuid: q.uuid,
        semantic: q.semantic,
        scorerKind: q.scorerKind,
        score: 1,
        maxScore: 1,
        correct: true,
      })),
    },
  };
}

// ── Validation ───────────────────────────────────────────────────────────────

export interface TestCodeCheck {
  ok: boolean;
  /** Message lỗi hiển thị dưới input (undefined khi ok). */
  error?: string;
}

/** Kiểm mã đề kiosk — trim + so khớp sheet.testCode (case-insensitive). */
export function verifySheetTestCode(sheet: SheetInfo, code: string): TestCodeCheck {
  const trimmed = code.trim();
  if (trimmed === '') {
    return { ok: false, error: 'Vui lòng nhập mã đề thi' };
  }
  if (trimmed.toUpperCase() !== sheet.testCode.toUpperCase()) {
    return { ok: false, error: 'Mã đề không đúng. Vui lòng kiểm tra lại mã in trên phiếu.' };
  }
  return { ok: true };
}

export interface PaperScoresCheck {
  /** Giá trị đã parse (chỉ part hợp lệ) — key = part.key. */
  values: Record<string, number>;
  /** Lỗi per part — key = part.key; object rỗng = toàn bộ hợp lệ. */
  errors: Record<string, string>;
  /** Tổng các part hợp lệ. */
  total: number;
  ok: boolean;
}

/**
 * Validate điểm giấy per part — port ràng buộc offline-input doltech (điểm
 * số nguyên trong scale của từng loại đề: TOEIC L/R 5–495, SAT R/W+M 200–800,
 * final-test per skill 0–100).
 */
export function validatePaperScores(
  parts: readonly SheetScorePart[],
  raw: Record<string, string>,
): PaperScoresCheck {
  const values: Record<string, number> = {};
  const errors: Record<string, string> = {};
  let total = 0;
  for (const part of parts) {
    const input = (raw[part.key] ?? '').trim();
    if (input === '') {
      errors[part.key] = `Vui lòng nhập điểm ${part.label}`;
      continue;
    }
    if (!/^-?\d+$/.test(input)) {
      errors[part.key] = `Điểm ${part.label} phải là số nguyên`;
      continue;
    }
    const value = Number.parseInt(input, 10);
    if (value < part.min || value > part.max) {
      errors[part.key] = `Điểm ${part.label} phải từ ${part.min} đến ${part.max}`;
      continue;
    }
    values[part.key] = value;
    total += value;
  }
  return { values, errors, total, ok: Object.keys(errors).length === 0 };
}

// ── View-model ───────────────────────────────────────────────────────────────

/** PartSummary cho intro card (port CardIntroduction) — dựng từ sheet.parts
 * (config đề: label + scale riêng từng loại sheet) thay vì group section như
 * TestFlowPage; thời lượng chia đều theo số part khi form chưa có. */
export function sheetPartSummaries(sheet: SheetInfo, form: ExamForm | null): PartSummary[] {
  const totalDuration = form?.durationSec ?? sheet.durationSec;
  const perPart = Math.ceil(totalDuration / Math.max(sheet.parts.length, 1));
  const questionCount = form?.questionCount ?? sheet.questionCount;
  return sheet.parts.map((part) => ({
    skill: part.skill,
    name: part.label,
    questionCount: Math.max(1, Math.round(questionCount / sheet.parts.length)),
    sectionCount: 1,
    durationSec: perPart,
  }));
}

// ── Live-first hooks (contract ghi ở header file) ────────────────────────────

export type SheetSource = 'live' | 'fixture' | 'none';

export function fetchPublicSheet(type: SheetType, id: string): Promise<SheetInfo> {
  return examsApi.get<SheetInfo>(
    `/api/exams/v1/public/sheet/${encodeURIComponent(type)}/${encodeURIComponent(id)}`,
  );
}

export interface PublicSheet {
  sheet: SheetInfo | null;
  source: SheetSource;
  isPending: boolean;
}

/**
 * usePublicSheet — live-first (contract GET /api/exams/v1/public/sheet/:type/:id);
 * lỗi bất kỳ → FIXTURE_SHEETS['type:id']; id lạ → source 'none' (kiosk 404).
 */
export function usePublicSheet(type: SheetType | null, id: string): PublicSheet {
  const query = useQuery({
    queryKey: ['public-sheet', type, id],
    queryFn: () => fetchPublicSheet(type!, id),
    enabled: type !== null && id !== '',
    retry: false,
    staleTime: 60_000,
  });

  if (type === null || id === '') {
    return { sheet: null, source: 'none', isPending: false };
  }
  if (query.isPending) {
    const fixture = FIXTURE_SHEETS[`${type}:${id}`] ?? null;
    return { sheet: fixture, source: fixture ? 'fixture' : 'none', isPending: true };
  }
  if (query.isError || !query.data) {
    const fixture = FIXTURE_SHEETS[`${type}:${id}`] ?? null;
    return { sheet: fixture, source: fixture ? 'fixture' : 'none', isPending: false };
  }
  return { sheet: query.data, source: 'live', isPending: false };
}

export interface SheetFormResult {
  form: ExamForm | null;
  source: SheetSource;
  isPending: boolean;
}

/** useSheetForm — live-first fetchForm (exams.yaml), fallback FIXTURE_SHEET_FORMS. */
export function useSheetForm(formId: string | undefined): SheetFormResult {
  const query = useQuery({
    queryKey: ['sheet-form', formId],
    queryFn: () => fetchForm(formId!),
    enabled: formId !== undefined && formId !== '',
    retry: false,
  });

  if (!formId) return { form: null, source: 'none', isPending: false };
  const fixture = FIXTURE_SHEET_FORMS[formId] ?? null;
  if (query.isPending) return { form: fixture, source: fixture ? 'fixture' : 'none', isPending: true };
  if (query.isError || !query.data) {
    return { form: fixture ?? null, source: fixture ? 'fixture' : 'none', isPending: false };
  }
  return { form: query.data, source: 'live', isPending: false };
}

export interface SheetAttemptResult {
  attempt: ExamAttempt | null;
  source: SheetSource;
  isPending: boolean;
}

/** Poll interval khi attempt đang pending/partial (đang chấm) — như TestFlowPage. */
export const SHEET_ATTEMPT_POLL_MS = 1_000;

/**
 * useSheetAttempt — live-first fetchAttempt + poll khi pending/partial; fallback
 * fixture scored (demo offline) khi endpoint lỗi.
 */
export function useSheetAttempt(attemptId: string | undefined): SheetAttemptResult {
  const query = useQuery({
    queryKey: ['sheet-attempt', attemptId],
    queryFn: () => fetchAttempt(attemptId!),
    enabled: attemptId !== undefined && attemptId !== '',
    retry: false,
    refetchInterval: (q) => {
      const status = q.state.data?.status;
      return status === 'pending' || status === 'partial' ? SHEET_ATTEMPT_POLL_MS : false;
    },
  });

  if (!attemptId) return { attempt: null, source: 'none', isPending: false };
  if (query.isPending) return { attempt: null, source: 'none', isPending: true };
  if (query.isError || !query.data) {
    // fallback cần formId — attemptId map qua fixture forms
    const formId =
      Object.values(FIXTURE_SHEET_FORMS).find((f) => f.mockAttemptId === attemptId)?.id ?? '';
    const fixture = formId ? fixtureSheetAttempt(formId) : null;
    return { attempt: fixture, source: fixture ? 'fixture' : 'none', isPending: false };
  }
  return { attempt: query.data, source: 'live', isPending: false };
}
