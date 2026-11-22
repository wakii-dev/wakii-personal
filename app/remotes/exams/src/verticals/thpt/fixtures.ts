// ─────────────────────────────────────────────────────────────────────────────
// Slice 3b T1 — fixtures evidence-based cho golden test (§17 Step 4).
//
// `type` giữ legacy enum key ĐẦY ĐỦ (khớp 1:1 với S0.5
// question-types.inventory.json + legacy-map) — trace ngược được về legacy.
// Shape question theo canonical schema của @wakii/question (10 semantics).
// Snapshot fixtures THẬT của S0.5 mở rộng vào k10/k12/g12/hsa là việc của
// S3b T3-1 (Appendix A: characterization green TRƯỚC khi port) — fixtures ở
// đây chỉ neo seam "same pipeline, only definition differs".
// ─────────────────────────────────────────────────────────────────────────────

/** k10 — English bank legacy (K10QuestionTypeEnum): phát âm + hội thoại. */
export const k10Fixture = [
  {
    uuid: 'k10-q1',
    type: 'K10QuestionTypeEnum.PRONUNCIATION',
    semantic: 'single-choice',
    options: [
      { key: 'A', content: 'chief' },
      { key: 'B', content: 'giraffe' },
      { key: 'C', content: 'genie' },
      { key: 'D', content: 'gentle' },
    ],
    correctOptions: ['B'],
    userAnswers: [],
  },
  {
    uuid: 'k10-q2',
    type: 'K10QuestionTypeEnum.CONVERSATION',
    semantic: 'single-choice',
    options: [
      { key: 'A', content: 'Never mind.' },
      { key: 'B', content: 'Here you are.' },
      { key: 'C', content: 'Yes, please.' },
      { key: 'D', content: 'It depends.' },
    ],
    correctOptions: ['C'],
    userAnswers: [],
  },
] as const;

/**
 * g12 — 2 semantics khác nhau để chứng minh pipeline không lừa: tiếng Anh (BASIC =
 * single-choice) + math bank (MathQuestionTypeEnum.GAP_FILL = text-blank,
 * variant math khi MathInput port).
 */
export const g12Fixture = [
  {
    uuid: 'g12-q1',
    type: 'G12EnglishQuestionTypeEnum.BASIC',
    semantic: 'single-choice',
    options: [
      { key: 'A', content: 'goes' },
      { key: 'B', content: 'go' },
      { key: 'C', content: 'going' },
      { key: 'D', content: 'gone' },
    ],
    correctOptions: ['B'],
    userAnswers: [],
  },
  {
    uuid: 'g12-q2',
    type: 'MathQuestionTypeEnum.GAP_FILL',
    semantic: 'text-blank',
    editorValue: {},
    blanks: [{ id: 'b1', no: 1, correctAnswer: '42' }],
    userAnswers: [],
  },
] as const;
