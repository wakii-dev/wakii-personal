// ─────────────────────────────────────────────────────────────────────────────
// HOI-7 — TOEIC parts model: bản port dữ liệu doltech
// libs/domains/toeic/src/lib/do-toeic-entrance-test/constants/index.ts
// (TOEICPart · TOEICPartText · ToeicStartQuestionNumber · TOEICTestType) +
// utils (getTOEICPartTestName), bỏ sang shape typed của wakii.
//
// UI/UX 1:1 doltech: full test 200 câu chia 7 part — Listening Parts 1–4
// (audio-driven, question-pages/listening) 100 câu; Reading Parts 5–7
// (question-pages/reading — P5 một cột `one-side`, P6/P7 two-pane) 100 câu.
// Question numbering chuẩn ETS: P1 1–6 · P2 7–31 · P3 32–70 · P4 71–100 ·
// P5 101–130 · P6 131–146 · P7 147–200.
// ─────────────────────────────────────────────────────────────────────────────

/** Skill split doltech `TOEICTestType` — LISTENING | READING. */
export type ToeicSkill = 'listening' | 'reading';

/** Key part doltech `TOEICPart` — giữ nguyên để trace ngược spec. */
export type ToeicPartId =
  | 'PART_1'
  | 'PART_2'
  | 'PART_3'
  | 'PART_4'
  | 'PART_5'
  | 'PART_6'
  | 'PART_7';

export interface ToeicPartDef {
  /** Số part 1–7 (== số cuối id). */
  part: number;
  id: ToeicPartId;
  /** 'Part 1'..'Part 7' — doltech TOEICPartText. */
  name: string;
  /** 'Listening test part N' | 'Reading test part N' — doltech getTOEICPartTestName. */
  testName: string;
  skill: ToeicSkill;
  /** Số câu của part (P1:6 P2:25 P3:39 P4:30 P5:30 P6:16 P7:54). */
  count: number;
  /** Câu bắt đầu — doltech ToeicStartQuestionNumber (P7 gộp 147–200). */
  startNo: number;
  /**
   * Guide cứng trên thanh đỏ doltech QuestionGroupWithoutGuideline
   * ('Select the correct answer' cho P1–P5). P6/P7 doltech để guide động
   * (groupTitle của question group) → không đặt ở đây.
   */
  directive?: string;
}

const SELECT_THE_CORRECT_ANSWER = 'Select the correct answer';

/** 7 part — thứ tự = thứ tự làm bài; nguồn count/start xem header file. */
export const TOEIC_PARTS: readonly ToeicPartDef[] = [
  {
    part: 1,
    id: 'PART_1',
    name: 'Part 1',
    testName: 'Listening test part 1',
    skill: 'listening',
    count: 6,
    startNo: 1,
    directive: SELECT_THE_CORRECT_ANSWER,
  },
  {
    part: 2,
    id: 'PART_2',
    name: 'Part 2',
    testName: 'Listening test part 2',
    skill: 'listening',
    count: 25,
    startNo: 7,
    directive: SELECT_THE_CORRECT_ANSWER,
  },
  {
    part: 3,
    id: 'PART_3',
    name: 'Part 3',
    testName: 'Listening test part 3',
    skill: 'listening',
    count: 39,
    startNo: 32,
    directive: SELECT_THE_CORRECT_ANSWER,
  },
  {
    part: 4,
    id: 'PART_4',
    name: 'Part 4',
    testName: 'Listening test part 4',
    skill: 'listening',
    count: 30,
    startNo: 71,
    directive: SELECT_THE_CORRECT_ANSWER,
  },
  {
    part: 5,
    id: 'PART_5',
    name: 'Part 5',
    testName: 'Reading test part 5',
    skill: 'reading',
    count: 30,
    startNo: 101,
    directive: SELECT_THE_CORRECT_ANSWER,
  },
  {
    part: 6,
    id: 'PART_6',
    name: 'Part 6',
    testName: 'Reading test part 6',
    skill: 'reading',
    count: 16,
    startNo: 131,
  },
  {
    part: 7,
    id: 'PART_7',
    name: 'Part 7',
    testName: 'Reading test part 7',
    skill: 'reading',
    count: 54,
    startNo: 147,
  },
] as const;

export const TOEIC_TOTAL_QUESTIONS = 200;

/** Parts 1–4 — cột Listening (audio-driven). */
export const TOEIC_LISTENING_PARTS: readonly ToeicPartDef[] = TOEIC_PARTS.filter(
  (p) => p.skill === 'listening',
);

/** Parts 5–7 — khối Reading (2-pane P6/P7). */
export const TOEIC_READING_PARTS: readonly ToeicPartDef[] = TOEIC_PARTS.filter(
  (p) => p.skill === 'reading',
);

/**
 * Part chứa question number (1-based). Ngoài 1..200 → throw LOUD (convention
 * wakii loud-fail registry — không silent-default như legacy switch/`''`).
 */
export function partOfQuestion(questionNo: number): ToeicPartDef {
  const part = TOEIC_PARTS.find((p) => questionNo >= p.startNo && questionNo < p.startNo + p.count);
  if (!part) {
    throw new Error(
      `TOEIC question number phải trong 1..${TOEIC_TOTAL_QUESTIONS}, nhận ${questionNo}`,
    );
  }
  return part;
}

/** Skill (listening/reading) của question number — split TOEICTestType doltech. */
export function skillOfQuestion(questionNo: number): ToeicSkill {
  return partOfQuestion(questionNo).skill;
}

/** Dải question number của part — `32 - 70` (title `Question 32 - 70` doltech). */
export function questionRangeText(part: ToeicPartDef): string {
  return `${part.startNo} - ${part.startNo + part.count - 1}`;
}
