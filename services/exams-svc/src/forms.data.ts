// forms.data.ts — MOCK test-form data (T3). Shape follows the question schema v1
// từ T1 (`app/shared/question/schema.ts` — 10 answer-semantics, mỗi question mang
// `semantic` + legacy `type` + rendererId/scorerKind qua SEMANTICS registry).
// exams-svc là service standalone (pnpm --ignore-workspace) nên KHÔNG import được
// @wakii/fe-shared (consumed-qua-source) — mocks giữ đúng shape một cách có cấu trúc;
// khi engine thật vào (S3a), form load từ `exams.test_forms` thay module này.
//
// Server view chứa các trường server-only (correctOptions / correctAnswers /
// correctAssignments / blanks[].correctAnswer) — payload trả student đã strip ở
// toStudentView() (schema v1 §21.3: "server-only field — stripped khỏi student
// payload ở API layer").

export type SemanticId =
  | 'single-choice'
  | 'multi-choice'
  | 'three-way'
  | 'select-per-statement'
  | 'text-blank'
  | 'select-into-blank'
  | 'drag-pair'
  | 'ordered-list'
  | 'record-audio'
  | 'categorize';

export interface ServerQuestion {
  uuid: string;
  /** Legacy enum value (mapKey family:key từ legacy-map S3a-T1) — trace ngược. */
  type: string;
  semantic: SemanticId;
  /** rendererId/scorerKind từ SEMANTICS registry (schema v1) — lặp lại ở đây cho client parse không cần registry. */
  rendererId: string;
  scorerKind: string;
  // per-semantic fields (subset dùng trong mock — đúng shape schema v1):
  options?: { key: string; content: unknown }[];
  correctOptions?: string[];
  preset?: string;
  statements?: { id: string; text: string }[];
  correctAnswers?: { statementId: string; value: string }[];
  editorValue?: unknown;
  blanks?: { id: string; no: number; correctAnswer: string }[];
  correctBlankAnswers?: { blankId: string; value: string }[];
  promptRef?: string;
  minDurationSec?: number;
  maxDurationSec?: number;
}

export interface FormSection {
  id: string;
  title: string;
  questions: ServerQuestion[];
}

export interface MockForm {
  id: string;
  title: string;
  vertical: string;
  level: string;
  durationSec: number;
  sections: FormSection[];
}

export const MOCK_FORM_IELTS: MockForm = {
  id: 'form-ielts-mock-001',
  title: 'IELTS Mock — Reading & Speaking mini',
  vertical: 'ielts',
  level: 'B1',
  durationSec: 1200,
  sections: [
      {
        id: 'sec-reading',
        title: 'Reading — gadgets & remote work',
        questions: [
          {
            // S1 single-choice — legacy mapKey ielts-core:QuestionTypeEnum.SINGLE_ANSWER
            uuid: '11111111-1111-4111-8111-000000000001',
            type: 'QuestionTypeEnum.SINGLE_ANSWER',
            semantic: 'single-choice',
            rendererId: 'single-choice',
            scorerKind: 'exact',
            options: [
              { key: 'a', content: 'It saves commuting time' },
              { key: 'b', content: 'It always increases salary' },
              { key: 'c', content: 'It removes the need for managers' },
            ],
            correctOptions: ['a'],
          },
          {
            // S2 multi-choice — legacy ielts-core:QuestionTypeEnum.MULTIPLE_ANSWER
            uuid: '11111111-1111-4111-8111-000000000002',
            type: 'QuestionTypeEnum.MULTIPLE_ANSWER',
            semantic: 'multi-choice',
            rendererId: 'multi-choice',
            scorerKind: 'exact-set',
            options: [
              { key: 'a', content: 'Video calls' },
              { key: 'b', content: 'Shared documents' },
              { key: 'c', content: 'Paper timesheets' },
              { key: 'd', content: 'Chat channels' },
            ],
            correctOptions: ['a', 'b', 'd'],
          },
          {
            // S3 three-way — legacy ielts-core:QuestionTypeEnum.TFN_ANSWER
            uuid: '11111111-1111-4111-8111-000000000003',
            type: 'QuestionTypeEnum.TFN_ANSWER',
            semantic: 'three-way',
            rendererId: 'three-way',
            scorerKind: 'exact',
            preset: 'true-false-not-given',
            statements: [
              { id: 'st-1', text: 'The survey covered more than a thousand employees.' },
              { id: 'st-2', text: 'Every company in the survey allows remote work.' },
            ],
            correctAnswers: [
              { statementId: 'st-1', value: 'true' },
              { statementId: 'st-2', value: 'not-given' },
            ],
          },
          {
            // S5 text-blank — legacy exercise-v2:ExerciseQuestionTypeEnum.COMPLETION_SENTENCE_GAP_FILL
            uuid: '11111111-1111-4111-8111-000000000004',
            type: 'ExerciseQuestionTypeEnum.COMPLETION_SENTENCE_GAP_FILL',
            semantic: 'text-blank',
            rendererId: 'text-blank',
            scorerKind: 'normalized-compare',
            editorValue: [{ type: 'paragraph', children: [{ text: 'Remote teams rely on async ' }, { blank: 'b1' }, { text: ' to stay aligned.' }] }],
            blanks: [
              { id: 'b1', no: 1, correctAnswer: 'communication' },
            ],
          },
        ],
      },
      {
        id: 'sec-speaking',
        title: 'Speaking — Part 1',
        questions: [
          {
            // S9 record-audio — legacy exercise-v2:ExerciseQuestionTypeEnum.CONVERSATION
            // (FreeSpeech recorder → scorerKind ai-grading; ở flow thật đi qua
            // grading.requested → ai-grading-svc. Mock: AI delay 2 phase — xem scoring.ts)
            uuid: '11111111-1111-4111-8111-000000000005',
            type: 'ExerciseQuestionTypeEnum.CONVERSATION',
            semantic: 'record-audio',
            rendererId: 'record-audio',
            scorerKind: 'ai-grading',
            promptRef: 'Introduce yourself: your name, your job or studies, and two of your hobbies.',
            minDurationSec: 30,
            maxDurationSec: 60,
          },
        ],
      },
    ],
};

export const MOCK_TOEIC_FORM: MockForm = {
  id: 'form-toeic-mock-001',
  title: 'TOEIC Mock — L&R mini',
  vertical: 'toeic',
  level: 'B1',
  durationSec: 1800,
  sections: [
    {
      // skill cho transform toeic-990 = 'listening' (sec-<skill> convention)
      id: 'sec-listening',
      title: 'Listening — Photographs & Q-Response mini',
      questions: [
        {
          uuid: '22222222-2222-4222-8222-000000000001',
          type: 'QuestionTypeEnum.SINGLE_ANSWER',
          semantic: 'single-choice',
          rendererId: 'single-choice',
          scorerKind: 'exact',
          options: [
            { key: 'a', content: 'He is fixing a bicycle' },
            { key: 'b', content: 'They are boarding a train' },
            { key: 'c', content: 'The room is being cleaned' },
          ],
          correctOptions: ['b'],
        },
        {
          uuid: '22222222-2222-4222-8222-000000000002',
          type: 'QuestionTypeEnum.SINGLE_ANSWER',
          semantic: 'single-choice',
          rendererId: 'single-choice',
          scorerKind: 'exact',
          options: [
            { key: 'a', content: 'At the reception desk' },
            { key: 'b', content: 'In the parking lot' },
            { key: 'c', content: 'On the second floor' },
          ],
          correctOptions: ['a'],
        },
        {
          uuid: '22222222-2222-4222-8222-000000000003',
          type: 'QuestionTypeEnum.MULTIPLE_ANSWER',
          semantic: 'multi-choice',
          rendererId: 'multi-choice',
          scorerKind: 'exact-set',
          options: [
            { key: 'a', content: 'Send the invoice' },
            { key: 'b', content: 'Sign the contract' },
            { key: 'c', content: 'Reschedule the meeting' },
          ],
          correctOptions: ['a', 'c'],
        },
      ],
    },
    {
      id: 'sec-reading',
      title: 'Reading — Incomplete Sentences & Completion mini',
      questions: [
        {
          uuid: '22222222-2222-4222-8222-000000000004',
          type: 'QuestionTypeEnum.SINGLE_ANSWER',
          semantic: 'single-choice',
          rendererId: 'single-choice',
          scorerKind: 'exact',
          options: [
            { key: 'a', content: 'although' },
            { key: 'b', content: 'despite' },
            { key: 'c', content: 'however' },
          ],
          correctOptions: ['b'],
        },
        {
          uuid: '22222222-2222-4222-8222-000000000005',
          type: 'ExerciseQuestionTypeEnum.COMPLETION_SENTENCE_GAP_FILL',
          semantic: 'text-blank',
          rendererId: 'text-blank',
          scorerKind: 'normalized-compare',
          editorValue: [{ type: 'paragraph', children: [{ text: 'Please submit the report by ' }, { blank: 'b1' }, { text: '.' }] }],
          blanks: [{ id: 'b1', no: 1, correctAnswer: 'Friday' }],
        },
        {
          uuid: '22222222-2222-4222-8222-000000000006',
          type: 'QuestionTypeEnum.TFN_ANSWER',
          semantic: 'three-way',
          rendererId: 'three-way',
          scorerKind: 'exact',
          preset: 'true-false-not-given',
          statements: [{ id: 'st-1', text: 'The memo announces a schedule change.' }],
          correctAnswers: [{ statementId: 'st-1', value: 'true' }],
        },
      ],
    },
  ],
};

// MOCK_FORMS = danh sách active form — start-herd cache (forms.cache.ts) prewarm
// đúng danh sách này lúc boot.
export const MOCK_FORMS: MockForm[] = [MOCK_FORM_IELTS, MOCK_TOEIC_FORM];

function findFormIn(forms: MockForm[], formId: string): MockForm | undefined {
  return forms.find((f) => f.id === formId);
}

export function findForm(formId: string): MockForm | undefined {
  return findFormIn(MOCK_FORMS, formId);
}

/** Student view — strip server-only answer fields (schema v1 §21.3 API-layer rule). */
export function toStudentQuestion(q: ServerQuestion): Record<string, unknown> {
  const student: Record<string, unknown> = { ...q };
  delete student.correctOptions;
  delete student.correctAnswers;
  delete student.correctBlankAnswers;
  if (q.blanks) {
    // blanks giữ id/no (định vị UI) — correctAnswer là server-only
    student.blanks = q.blanks.map(({ id, no }) => ({ id, no }));
  }
  return student;
}

export function formQuestions(form: MockForm): ServerQuestion[] {
  return form.sections.flatMap((s) => s.questions);
}
