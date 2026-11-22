// HOI-14 — Full-runner domain model (port doltech
// libs/domains/ai-mock-test/src/lib/shared/utils/{constants,types} + catalog).
// S1 wakii chưa có exams-svc "list đề" → catalog FE-side (giữ nhịp exams.ts:
// đợi svc thì đổi thành useQuery — UI không đổi). Speaking reuse prompt của
// MOCK_EXAMS (exams.ts), thêm suggestion; writing là task 2 essay IELTS.
//
// Màu/visual token 100% từ @wakii/fe-shared/dol-theme — xem style string trong
// từng component (pattern app/remotes/exams ToeicVertical).

/** Mirror SkillEnum (doltech @doltech/utils/constants) — thu hẹp về 2 skill có do-test. */
export type AiMockTestSkill = 'writing' | 'speaking';

/** Mirror AiMockTestTypeEnum — S1 full-runner hỗ trợ 2 dạng điển hình. */
export const AiMockTestTypeEnum = {
  WRITING_TASK_2: 'WRITING_TASK_2',
  SPEAKING_PART_1: 'SPEAKING_PART_1',
  SPEAKING_PART_2: 'SPEAKING_PART_2',
  SPEAKING_PART_3: 'SPEAKING_PART_3',
} as const;
export type AiMockTestType = (typeof AiMockTestTypeEnum)[keyof typeof AiMockTestTypeEnum];

/** Mirror AI_MOCK_TEST_TYPE_NAME (doltech shared/utils/constants). */
export const AI_MOCK_TEST_TYPE_NAME: Record<AiMockTestType, string> = {
  [AiMockTestTypeEnum.WRITING_TASK_2]: 'Writing task 2',
  [AiMockTestTypeEnum.SPEAKING_PART_1]: 'Speaking part 1',
  [AiMockTestTypeEnum.SPEAKING_PART_2]: 'Speaking part 2',
  [AiMockTestTypeEnum.SPEAKING_PART_3]: 'Speaking part 3',
};

/** Mirror IELTS_CRITERIA_NAME (doltech shared/utils/constants). */
export const IELTS_CRITERIA_NAME: Record<string, string> = {
  TA: 'Task Achievement',
  CC: 'Coherence and Cohesion',
  LR: 'Lexical Resource',
  GRA: 'Grammatical Range and Accuracy',
  FC: 'Fluency and Coherence',
  P: 'Pronunciation',
};

/** Thứ tự criteria hiển thị theo skill (doltech writing: TA/CC/LR/GRA;
 * speaking single: sortArrayObjectWithGivenOrder ['FC','LR','GRA','P']). */
export const CRITERIA_ORDER: Record<AiMockTestSkill, string[]> = {
  writing: ['TA', 'CC', 'LR', 'GRA'],
  speaking: ['FC', 'LR', 'GRA', 'P'],
};

export type MockExamLevel = 'A2' | 'B1' | 'B2' | 'C1';

/** Đề writing (port AiMockTestModel — WritingTask2: question + min/max words). */
export interface FullRunnerWritingExam {
  skill: 'writing';
  type: typeof AiMockTestTypeEnum.WRITING_TASK_2;
  id: string;
  title: string;
  level: MockExamLevel;
  /** Đề bài essay (doltech aiMockTest.question). */
  question: string;
  /** Giới hạn từ (doltech minWords/maxWords — chặn nộp ngoài khoảng). */
  minWords: number;
  maxWords: number;
  description: string;
}

/** Đề speaking (port AiMockTestModel — single question + suggestion + duration). */
export interface FullRunnerSpeakingExam {
  skill: 'speaking';
  type: AiMockTestType;
  id: string;
  title: string;
  level: MockExamLevel;
  /** Đề bài nói (doltech aiMockTest.question — gửi làm prompt khi nộp). */
  question: string;
  /** Gợi ý ý tưởng (doltech aiMockTest.suggestion). */
  suggestion?: string;
  /** Thời lượng tối đa mỗi lần ghi âm — giây (doltech maxUploadTimeInSeconds). */
  durationSec: number;
  /** Thời lượng tối thiểu để nộp — giây (doltech minUploadTimeInSeconds). */
  minDurationSec?: number;
  description: string;
}

export type FullRunnerExam = FullRunnerWritingExam | FullRunnerSpeakingExam;

/** Catalog full-runner — 1 đề writing task 2 + speaking port từ MOCK_EXAMS. */
export const FULL_RUNNER_EXAMS: FullRunnerExam[] = [
  {
    skill: 'writing',
    type: AiMockTestTypeEnum.WRITING_TASK_2,
    id: 'writing-task2-education',
    title: 'Essay: Giáo dục online',
    level: 'B2',
    question:
      'Some people believe that online education is as effective as traditional classroom learning, while others disagree. Discuss both views and give your own opinion.',
    minWords: 250,
    maxWords: 340,
    description: 'Writing task 2 — discussion essay, tối thiểu 250 từ.',
  },
  {
    skill: 'writing',
    type: AiMockTestTypeEnum.WRITING_TASK_2,
    id: 'writing-task2-environment',
    title: 'Essay: Môi trường',
    level: 'C1',
    question:
      'Many countries are making it harder for petrol and diesel cars to be sold. Do the advantages of this policy outweigh the disadvantages?',
    minWords: 250,
    maxWords: 340,
    description: 'Writing task 2 — advantage/disadvantage essay.',
  },
  {
    skill: 'speaking',
    type: AiMockTestTypeEnum.SPEAKING_PART_2,
    id: 'speaking-part2-place',
    title: 'Speaking part 2: Nơi bạn yêu thích',
    level: 'B1',
    question:
      'Describe a place you like to visit on weekends. You should say: where it is, what you do there, and why you like it.',
    suggestion: 'Trả lời theo cue card: where / what / why + một ví dụ cụ thể.',
    durationSec: 120,
    minDurationSec: 30,
    description: 'Cue card — nói 1–2 phút.',
  },
  {
    skill: 'speaking',
    type: AiMockTestTypeEnum.SPEAKING_PART_3,
    id: 'speaking-part3-wfh',
    title: 'Speaking part 3: Làm việc từ xa',
    level: 'B2',
    question:
      'Some companies let employees work from home permanently. Do you think this is a good idea? Give two reasons and one example from your own experience.',
    suggestion: 'Quan điểm → 2 lý do → 1 ví dụ cá nhân → kết luận ngắn.',
    durationSec: 120,
    minDurationSec: 10,
    description: 'Thảo luận quan điểm kèm lý lẽ + ví dụ.',
  },
];

/**
 * Đếm từ (port @doltech/utils/lib/sentence wordCountIncludeDash — tách whitespace,
 * lọc rỗng; không kéo nlp vào remote).
 */
export function wordCount(text: string): number {
  return (text || '').trim().split(/\s+/).filter((w) => w.length > 0).length;
}

/** Port @doltech/utils/lib/number roundDownHalf — làm tròn XUỐNG nửa đơn vị. */
export function roundDownHalf(value: number): number {
  return Math.floor(value * 2) / 2;
}

/** Điểm thô 0–100 của provider (fake grading) → band IELTS (nửa đơn vị). */
export function percentToBand(percent: number): number {
  return roundDownHalf((percent / 100) * 9);
}

/** Band hiển thị dạng 1 chữ số thập phân khi lẻ (7.5), nguyên khi chẵn (7). */
export function formatBand(band: number): string {
  return Number.isInteger(band) ? String(band) : band.toFixed(1);
}

/** mm:ss cho thời lượng ghi âm (mirror formatSec useSpeechRecorder — export lại cho pages). */
export function formatSec(totalSec: number): string {
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}
