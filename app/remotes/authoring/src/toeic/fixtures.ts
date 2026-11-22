// fixtures — đề mẫu TOEIC cho data-entry mode (KHÔNG gọi API thật — brief: fixture/
// localStorage). Shape mirror payload doltech: parts 1-7, question groups 2-4 câu,
// audio script (part 1-4), passage theo template (part 6/7), đáp án giữ ở data-entry
// để edit/preview. Số câu chuẩn TOEIC 200 (ToeicStartQuestionNumber).
import {
  PublishedForTypeEnum,
  StatusTypeEnum,
  ToeicListeningPartTypeEnum,
  ToeicReadingPartTypeEnum,
  ToeicTestTypeEnum,
} from './constants';
import type { ToeicTestRecord } from './model';

const D = (n: number) => new Date(Date.UTC(2026, 8, n)).toISOString();

function mcq(
  id: string,
  number: number,
  content: string,
  options: string[],
  correct: string,
  extra: { explanation?: string; knowledgeCode?: string } = {},
) {
  return {
    id,
    number,
    content,
    options: options.map((content, i) => ({ key: 'ABCD'[i], content })),
    correctOptions: [correct],
    explanation: extra.explanation,
    knowledgeCode: extra.knowledgeCode,
  };
}

/** Listening full test — 4 part (6+25+30+30 = 91 câu… demo giữ nhóm mẫu mỗi part). */
function listeningFull(): ToeicTestRecord {
  return {
    id: 'tf-lis-1',
    testId: 'TF_LS_001',
    testName: 'TOEIC 550 - Listening full test - 09.2026',
    testType: ToeicTestTypeEnum.FULL_LISTENING,
    levelCode: 'TOEIC_550',
    examSource: 'ETS',
    typeLabel: 'Listening full test',
    totalQuestion: 100,
    testDuration: 45 * 60 * 1000,
    documentStatus: StatusTypeEnum.PUBLISH,
    publishFor: PublishedForTypeEnum.FOR_ALL,
    usedCount: 2,
    createdBy: 'lan.de',
    createdAt: D(12),
    lastModifiedAt: D(20),
    parts: [
      {
        id: 'p1',
        partType: ToeicListeningPartTypeEnum.PART_1,
        partName: 'Part 1',
        directions: 'Directions: For each question in this part, you will hear four statements about a picture in your test book.',
        totalQuestions: 6,
        groups: [
          {
            id: 'p1-g1',
            partType: ToeicListeningPartTypeEnum.PART_1,
            title: 'Question 1 refers to the following photograph.',
            audioScript:
              '(A) The man is reading a newspaper.\n(B) The chairs are being arranged.\n(C) The woman is typing on a keyboard.\n(D) Some of the shelves are empty.',
            questions: [
              mcq('p1-q1', 1, 'Choose the statement that best describes the picture.', ['A', 'B', 'C', 'D'], 'A', {
                explanation: 'Ảnh mô tả người đàn ông đang đọc báo.',
              }),
            ],
          },
        ],
      },
      {
        id: 'p2',
        partType: ToeicListeningPartTypeEnum.PART_2,
        partName: 'Part 2',
        directions: 'Directions: You will hear a question or statement and three responses spoken in English.',
        totalQuestions: 25,
        groups: [
          {
            id: 'p2-g1',
            partType: ToeicListeningPartTypeEnum.PART_2,
            title: 'Question 7.',
            audioScript: "Where did the team hold its quarterly review?\n(A) At the head office.\n(B) For two hours.\n(C) Yes, every quarter.",
            questions: [
              mcq('p2-q7', 7, 'Select the best response to the question.', ['A', 'B', 'C'], 'A'),
            ],
          },
        ],
      },
      {
        id: 'p3',
        partType: ToeicListeningPartTypeEnum.PART_3,
        partName: 'Part 3',
        directions: 'Directions: You will hear some conversations between two or more people.',
        totalQuestions: 30,
        groups: [
          {
            id: 'p3-g1',
            partType: ToeicListeningPartTypeEnum.PART_3,
            title: 'Questions 32-34 refer to the following conversation.',
            audioScript:
              'M: The delivery of office supplies should arrive before noon.\nW: Good — the printer paper is almost gone.\nM: I’ll ask reception to call us when the truck gets here.',
            questions: [
              mcq('p3-q32', 32, 'What are the speakers mainly discussing?', ['A delivery', 'A holiday', 'A repair', 'A training'], 'A'),
              mcq('p3-q33', 33, 'What does the woman say is almost gone?', ['Printer paper', 'Coffee', 'Envelopes', 'Ink cartridges'], 'A'),
              mcq('p3-q34', 34, 'What will the man probably do next?', ['Call reception', 'Cancel the order', 'Email the supplier', 'Move the truck'], 'A'),
            ],
          },
        ],
      },
      {
        id: 'p4',
        partType: ToeicListeningPartTypeEnum.PART_4,
        partName: 'Part 4',
        directions: 'Directions: You will hear some talks given by a single speaker.',
        totalQuestions: 30,
        groups: [
          {
            id: 'p4-g1',
            partType: ToeicListeningPartTypeEnum.PART_4,
            title: 'Questions 71-73 refer to the following recorded announcement.',
            audioScript:
              'Attention shoppers: The furniture department on the third floor will close early today for restocking. It will reopen tomorrow morning at nine.',
            questions: [
              mcq('p4-q71', 71, 'Who most likely is listening to the announcement?', ['Store customers', 'Furniture makers', 'Truck drivers', 'Security guards'], 'A'),
              mcq('p4-q72', 72, 'Why will the department close early?', ['To restock shelves', 'For a holiday', 'For a repair', 'For training'], 'A'),
              mcq('p4-q73', 73, 'When will the department reopen?', ['Tomorrow at 9', 'Tonight at 6', 'Next week', 'This afternoon'], 'A'),
            ],
          },
        ],
      },
    ],
  };
}

/** Reading full test — part 5/6/7. */
function readingFull(): ToeicTestRecord {
  return {
    id: 'tf-read-1',
    testId: 'TF_RD_001',
    testName: 'TOEIC 550 - Reading full test - 09.2026',
    testType: ToeicTestTypeEnum.FULL_READING,
    levelCode: 'TOEIC_550',
    examSource: 'HACKER',
    typeLabel: 'Reading full test',
    totalQuestion: 100,
    testDuration: 75 * 60 * 1000,
    documentStatus: StatusTypeEnum.EDITING,
    publishFor: null,
    usedCount: 0,
    createdBy: 'lan.de',
    createdAt: D(14),
    lastModifiedAt: D(18),
    parts: [
      {
        id: 'p5',
        partType: ToeicReadingPartTypeEnum.PART_5,
        partName: 'Part 5',
        directions: 'Directions: A word or phrase is missing in each of the sentences below. Select the best answer.',
        totalQuestions: 30,
        groups: [
          {
            id: 'p5-g1',
            partType: ToeicReadingPartTypeEnum.PART_5,
            title: 'Question 101.',
            questions: [
              mcq(
                'p5-q101',
                101,
                'The quarterly report was prepared by the ______ department.',
                ['finance', 'finances', 'financial', 'financially'],
                'C',
                { knowledgeCode: 'R_P5_WORD_FORM', explanation: 'Cần tính từ bổ nghĩa cho danh từ "department".' },
              ),
            ],
          },
        ],
      },
      {
        id: 'p6',
        partType: ToeicReadingPartTypeEnum.PART_6,
        partName: 'Part 6',
        directions: 'Directions: Read the texts that follow. A word, phrase, or sentence is missing in parts of each text.',
        totalQuestions: 16,
        groups: [
          {
            id: 'p6-g1',
            partType: ToeicReadingPartTypeEnum.PART_6,
            title: 'Questions 131-133 refer to the following e-mail.',
            passage: {
              template: 'MAIL',
              title: 'Schedule change',
              headerContent: { to: 'All staff', from: 'Facilities Team', date: 'September 18' },
              body:
                'Dear staff,\n\nThe annual building inspection ______(131) originally planned for Friday has been moved to Monday. Please clear the hallways by 5 p.m. ______(132). We appreciate your ______(133).',
            },
            questions: [
              mcq('p6-q131', 131, '', ['was', 'were', 'has', 'will'], 'A', { knowledgeCode: 'R_P6_TENSES' }),
              mcq('p6-q132', 132, '', ['sharp', 'sharply', 'sharpen', 'sharpness'], 'A', { knowledgeCode: 'R_P6_VOCABULARY' }),
              mcq('p6-q133', 133, '', ['cooperation', 'cooperate', 'cooperative', 'cooperatively'], 'A', { knowledgeCode: 'R_P6_WORD_FORM' }),
            ],
          },
        ],
      },
      {
        id: 'p7',
        partType: ToeicReadingPartTypeEnum.PART_7,
        partName: 'Part 7',
        directions: 'Directions: In this part you will read a selection of texts, such as magazine and newspaper articles, e-mails, and instant messages.',
        totalQuestions: 54,
        groups: [
          {
            id: 'p7-g1',
            partType: ToeicReadingPartTypeEnum.PART_7,
            title: 'Questions 147-149 refer to the following article.',
            passage: {
              template: 'WEB',
              title: 'Remote work rises in the region',
              body:
                'A new survey finds that 42 percent of companies in the region now allow employees to work from home at least two days a week. Analysts say the trend is driven by lower office costs and improved video-conferencing tools.',
            },
            questions: [
              mcq('p7-q147', 147, 'What percentage of companies allow remote work?', ['42 percent', '24 percent', '52 percent', '14 percent'], 'A', { knowledgeCode: 'R_P7_SINGLE_DETAIL' }),
              mcq('p7-q148', 148, 'According to analysts, what is one reason for the trend?', ['Lower office costs', 'New tax laws', 'Employee vacations', 'Office repairs'], 'A', { knowledgeCode: 'R_P7_SINGLE_DETAIL' }),
              mcq('p7-q149', 149, 'What is the main idea of the article?', ['Remote work is increasing', 'Offices are closing', 'Surveys are inaccurate', 'Conferencing tools are failing'], 'A', { knowledgeCode: 'R_P7_MAIN_IDEA' }),
            ],
          },
        ],
      },
    ],
  };
}

/** Full test 2 skills — ghép listening + reading (contentIds order 1/2). */
function fullTest(): ToeicTestRecord {
  return {
    id: 'tf-full-1',
    testId: 'TF_FULL_001',
    testName: 'TOEIC 550 - Full test 2 skills - 09.2026',
    testType: ToeicTestTypeEnum.FULL_TEST,
    levelCode: 'TOEIC_550',
    examSource: 'ETS',
    typeLabel: 'Full test 2 skills',
    totalQuestion: 200,
    testDuration: 120 * 60 * 1000,
    documentStatus: StatusTypeEnum.EDITING,
    publishFor: PublishedForTypeEnum.FOR_ALL,
    usedCount: 0,
    createdBy: 'lan.de',
    createdAt: D(21),
    lastModifiedAt: D(29),
    contentIds: ['tf-lis-1', 'tf-read-1'],
    parts: [],
  };
}

/** Practice — listening part 1 + reading part 5. */
function listeningPractice(): ToeicTestRecord {
  const lis = listeningFull();
  return {
    ...lis,
    id: 'tp-lis-1',
    testId: 'TP_LS_001',
    testName: 'TOEIC 350 - Listening part 1 - 09.2026',
    testType: ToeicTestTypeEnum.LISTENING,
    levelCode: 'TOEIC_350',
    examSource: 'YBM',
    typeLabel: 'Practice test',
    partType: ToeicListeningPartTypeEnum.PART_1,
    directions: lis.parts[0].directions,
    totalQuestion: 6,
    testDuration: 5 * 60 * 1000,
    documentStatus: StatusTypeEnum.PUBLISH,
    publishFor: PublishedForTypeEnum.FOR_ALL,
    usedCount: 1,
    createdAt: D(8),
    lastModifiedAt: D(9),
    parts: [lis.parts[0]],
  };
}

function readingPractice(): ToeicTestRecord {
  const read = readingFull();
  return {
    ...read,
    id: 'tp-read-1',
    testId: 'TP_RD_001',
    testName: 'TOEIC 750 - Reading part 5 - 09.2026',
    testType: ToeicTestTypeEnum.READING,
    levelCode: 'TOEIC_750',
    examSource: 'LONGMAN',
    typeLabel: 'Practice test',
    partType: ToeicReadingPartTypeEnum.PART_5,
    directions: read.parts[0].directions,
    totalQuestion: 30,
    testDuration: 15 * 60 * 1000,
    documentStatus: StatusTypeEnum.DRAFT,
    publishFor: PublishedForTypeEnum.NOBODY,
    usedCount: 0,
    createdAt: D(11),
    lastModifiedAt: D(11),
    parts: [read.parts[0]],
  };
}

/** Mini test — bản rút gọn practice (mini: true — filter listing theo miniFlag). */
function miniTest(): ToeicTestRecord {
  const p = listeningPractice();
  return {
    ...p,
    id: 'tm-lis-1',
    testId: 'TM_LS_001',
    testName: 'TOEIC 350 - Mini test part 1 - 09.2026',
    typeLabel: 'Mini test',
    mini: true,
    totalQuestion: 1,
    testDuration: 2 * 60 * 1000,
    documentStatus: StatusTypeEnum.DRAFT,
    publishFor: null,
    usedCount: 0,
    parts: [
      {
        ...p.parts[0],
        totalQuestions: 1,
        groups: [p.parts[0].groups[0]],
      },
    ],
  };
}

/** Seed bộ đề mặc định — mỗi mode listing đều có dữ liệu để thao tác create/edit/preview. */
export function seedToeicTests(): ToeicTestRecord[] {
  return [fullTest(), listeningFull(), readingFull(), listeningPractice(), readingPractice(), miniTest()];
}

export const TOEIC_SEED_FIXTURES = seedToeicTests();
