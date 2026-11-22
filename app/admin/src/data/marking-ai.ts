// Mid-final AI marking — mock data port 1:1 doltech mid-final-test
// (components/ResultEssayChatGPT.tsx + MarkingOverall + MarkingContentStreaming +
// MarkingComment — AI chấm IELTS Writing Task 2 streaming qua GraphQL subscription
// streamMarkingWriting* — chat-gpt-subscription.ts).
// Shape result mirror response subscription: criteria [{name: TR/CC/LR/GRA, score,
// feedback[]}] · overall {score, feedback, majorCorrections[], improvementSuggestions[],
// positiveAspects[]} · corrections [{original, corrected, explanation}] (DiffViewer).
// AI streaming ở wakii = mock (setInterval seeded progress) — KHÔNG gọi API thật.
export type AiCriteriaName = 'TR' | 'CC' | 'LR' | 'GRA';

export interface AiCriterionResult {
  name: AiCriteriaName;
  /** Band score 0–9. */
  score: number;
  /** Feedback bullet list — MarkingContentStreaming OutlineList. */
  feedback: string[];
}

export interface AiCorrection {
  original: string;
  corrected: string;
  explanation: string;
}

export interface AiOverallResult {
  score: number;
  feedback: string;
  majorCorrections: string[];
  improvementSuggestions: string[];
  positiveAspects: string[];
}

export interface AiMarkingResult {
  criteria: AiCriterionResult[];
  overall: AiOverallResult;
  corrections: AiCorrection[];
}

export type AiMarkingStatus = 'WAITING' | 'STREAMING' | 'AI_DONE' | 'TEACHER_CONFIRMED';

export interface AiMarkingQueueItem {
  id: string;
  studentName: string;
  testName: string;
  /** Đề IELTS Writing Task 2 (PanelToggle 'Task' — disabled textarea doltech). */
  ieltsTask: string;
  /** Bài làm HV (PanelToggle 'Essay' — min 250 từ để tránh spam). */
  essay: string;
  wordCount: number;
  submittedAt: string;
  status: AiMarkingStatus;
  result: AiMarkingResult;
  /** GV override sau khi AI xong — final band + ghi chú (null khi chưa override). */
  teacherOverride?: {
    overallBand: number;
    criteriaBands: Partial<Record<AiCriteriaName, number>>;
    note: string;
    confirmedAt: string;
  };
}

/** Tiêu chí panel — title 1:1 ResultEssayChatGPT (PanelToggle title + thứ tự stream). */
export const AI_CRITERIA_PANELS: ReadonlyArray<{
  name: AiCriteriaName;
  title: string;
}> = [
  { name: 'TR', title: 'Task response (TR):' },
  { name: 'CC', title: 'Coherence & Cohesion (CC):' },
  { name: 'LR', title: 'Lexical resource (LR):' },
  { name: 'GRA', title: 'Grammatical range & accuracy (GRA):' },
];

/** Thứ tự streaming mock — 4 criteria rồi Overall rồi Comment (parity subscription). */
export const AI_STREAM_STEPS: ReadonlyArray<{
  key: 'TR' | 'CC' | 'LR' | 'GRA' | 'OVERALL' | 'CORRECTIONS';
  label: string;
}> = [
  { key: 'TR', label: 'Task response (TR)' },
  { key: 'CC', label: 'Coherence & Cohesion (CC)' },
  { key: 'LR', label: 'Lexical resource (LR)' },
  { key: 'GRA', label: 'Grammatical range & accuracy (GRA)' },
  { key: 'OVERALL', label: 'Overall' },
  { key: 'CORRECTIONS', label: 'Comments' },
];

const IELTS_TASK_1 =
  'Some people believe that children should be taught how to manage money at school. ' +
  'To what extent do you agree or disagree?';

const ESSAY_1 =
  'It is often argued that financial literacy should be part of the school curriculum. ' +
  'I completely agree with this view because money management is a fundamental life skill ' +
  'and teaching it early helps young people avoid serious financial mistakes in adulthood.\n\n' +
  'Firstly, managing money is an essential skill that every person needs in their daily life. ' +
  'Unlike many subjects taught at school, personal finance affects everyone regardless of their ' +
  'future career. For example, young adults who understand budgeting are less likely to fall ' +
  'into debt when they start living independently. If schools taught children how to plan a ' +
  'budget, compare prices or save for goals, they would be much better prepared for adult life.\n\n' +
  'Secondly, early education can prevent serious financial problems later. Many people take out ' +
  'loans or credit cards without understanding interest rates, which leads to long-term debt. ' +
  'In contrast, students who learn about compound interest at school can make informed decisions ' +
  'about borrowing and investing. This knowledge is especially valuable in countries where ' +
  'consumer credit is growing rapidly.\n\n' +
  'In conclusion, I strongly believe that schools should teach children how to manage money ' +
  'because it prepares them for real-life challenges and protects them from preventable ' +
  'financial difficulties. Governments should include financial literacy as a compulsory subject.';

const IELTS_TASK_2 =
  'Nowadays many students choose to study abroad instead of studying in their home country. ' +
  'Do the advantages of studying abroad outweigh the disadvantages?';

const ESSAY_2 =
  'These days, studying overseas has become increasingly popular among young people. ' +
  'Although there are some drawbacks such as high costs and homesickness, I believe the ' +
  'advantages of studying abroad are greater.\n\n' +
  'On the one hand, studying in a foreign country has several disadvantages. The most obvious ' +
  'one is the financial burden: tuition fees and living expenses in developed countries are ' +
  'much higher than at home, so many families struggle to afford them. In addition, students ' +
  'living far from home may suffer from loneliness and culture shock, which can negatively ' +
  'affect their academic performance.\n\n' +
  'On the other hand, the benefits are more significant. Firstly, living in an English-speaking ' +
  'environment helps students improve their language skills much faster than studying at home. ' +
  'Secondly, students who study abroad learn to become independent — they have to cook, manage ' +
  'money and solve problems by themselves. Finally, a degree from a foreign university often ' +
  'gives graduates an advantage when applying for jobs in the global market.\n\n' +
  'In conclusion, despite the high cost and emotional challenges, I believe that studying ' +
  'abroad brings more benefits than drawbacks because of the language improvement, independence ' +
  'and better career opportunities it offers.';

const RESULT_1: AiMarkingResult = {
  criteria: [
    {
      name: 'TR',
      score: 7.0,
      feedback: [
        'Đáp ứng đầy đủ yêu cầu đề bài, quan điểm rõ ràng và nhất quán xuyên suốt bài viết.',
        'Các ý chính được mở rộng và hỗ trợ bằng ví dụ phù hợp.',
        'Kết luận tóm tắt tốt quan điểm, có thể mở rộng thêm chiều sâu ở đoạn body 2.',
      ],
    },
    {
      name: 'CC',
      score: 6.5,
      feedback: [
        'Sắp xếp ý logic, mỗi đoạn có chủ đề rõ ràng.',
        'Sử dụng tốt từ nối ("Firstly", "In contrast", "In conclusion") nhưng đôi lúc lặp lại.',
        'Nên đa dạng hóa referencing để tránh lặp từ ("financial" xuất hiện dày).',
      ],
    },
    {
      name: 'LR',
      score: 6.5,
      feedback: [
        'Từ vựng phù hợp chủ đề: "financial literacy", "compound interest", "consumer credit".',
        'Có một số cụm hay: "fall into debt", "make informed decisions".',
        'Lỗi nhỏ: "serious financial mistakes" — nên dùng "costly financial mistakes" cho tự nhiên hơn.',
      ],
    },
    {
      name: 'GRA',
      score: 6.0,
      feedback: [
        'Kết hợp được câu đơn và câu phức, câu điều kiện loại 2 dùng đúng.',
        'Một số lỗi Agreement: "many people takes" (đoạn 3) — chủ ngữ số nhiều cần động từ nguyên mẫu.',
        'Dấu câu chuẩn, chỉ vài chỗ thừa dấu phẩy trước "which".',
      ],
    },
  ],
  overall: {
    score: 6.5,
    feedback:
      'Bài viết trả lời trực tiếp câu hỏi với quan điểm rõ ràng, lập luận có ví dụ minh họa. ' +
      'Từ vựng academic phù hợp chủ đề tài chính, câu phức dùng tương đối chính xác. Để đạt band 7.0+, ' +
      'cần giảm lỗi ngữ pháp nhỏ và đa dạng hóa từ nối.',
    majorCorrections: [
      '"Many people takes out loans" → "Many people take out loans" (subject–verb agreement).',
      '"helps young people avoid serious financial mistakes" → "help young people avoid costly financial mistakes".',
    ],
    improvementSuggestions: [
      'Đa dạng từ nối: thay "Firstly/Secondly" bằng "To begin with/Furthermore".',
      'Thêm 1 ví dụ số liệu cụ thể ở đoạn body 2 để tăng sức thuyết phục.',
      'Luyện paraphrase "manage money" (budgeting, handle personal finances) để giảm lặp từ.',
    ],
    positiveAspects: [
      'Cấu trúc 4 đoạn chuẩn academic, mở–thân–kết rõ ràng.',
      'Quan điểm nhất quán "completely agree" và được bảo vệ xuyên suốt.',
      'Từ vựng chủ đề tài chính phong phú và dùng đúng ngữ cảnh.',
    ],
  },
  corrections: [
    {
      original: 'Unlike many subjects taught at school, personal finance affects everyone.',
      corrected: 'Unlike many other subjects taught at school, personal finance affects everyone.',
      explanation: 'Thêm "other" để so sánh đúng: "personal finance" cũng là một môn ở trường.',
    },
    {
      original: 'Many people takes out loans or credit cards without understanding interest rates.',
      corrected: 'Many people take out loans or use credit cards without understanding interest rates.',
      explanation:
        'Subject–verb agreement: "people" số nhiều → "take". "Use credit cards" chính xác hơn "take out credit cards".',
    },
    {
      original:
        'This knowledge is especially valuable in countries where consumer credit is growing rapidly.',
      corrected: 'This knowledge is especially valuable in countries where consumer credit is growing rapidly.',
      explanation: 'Câu đúng — giữ nguyên làm ví dụ câu phức tốt với mệnh đề quan hệ "where".',
    },
  ],
};

const RESULT_2: AiMarkingResult = {
  criteria: [
    {
      name: 'TR',
      score: 6.0,
      feedback: [
        'Trả lời câu hỏi "advantages outweigh disadvantages" — có so sánh 2 chiều.',
        'Quan điểm rõ nhưng đoạn disadvantages hơi ngắn, nên mở rộng 1 ý nữa.',
      ],
    },
    {
      name: 'CC',
      score: 6.0,
      feedback: [
        'Dùng tốt cụm mở đoạn "On the one hand / On the other hand".',
        'Liên kết trong đoạn còn lặp "Secondly/Finally" — nên thay bằng cấu trúc khác.',
      ],
    },
    {
      name: 'LR',
      score: 6.0,
      feedback: [
        'Từ vựng ổn: "financial burden", "culture shock", "global market".',
        'Một số từ lặp nhiều: "students", "studying abroad" — paraphrase thêm.',
      ],
    },
    {
      name: 'GRA',
      score: 5.5,
      feedback: [
        'Câu phức dùng được: "which can negatively affect their academic performance" — mệnh đề quan hệ đúng.',
        'Lỗi dấu câu: "the financial burden: tuition fees…" — dấu hai chấm nên thay bằng dấu gạch hoặc chia thành 2 câu.',
      ],
    },
  ],
  overall: {
    score: 6.0,
    feedback:
      'Bài viết có cấu trúc rõ, trả lời đúng câu hỏi và có ví dụ. Từ vựng phù hợp nhưng còn lặp, ' +
      'ngữ pháp tương đối chính xác với vài lỗi nhỏ. Cần mở rộng đoạn disadvantages và đa dạng từ nối ' +
      'để hướng tới band 6.5.',
    majorCorrections: [
      '"students who study abroad learn to become independent — they have to cook" → "students who study abroad learn to become independent: they have to cook".',
    ],
    improvementSuggestions: [
      'Mở rộng đoạn disadvantages thêm 1 lý do (ví dụ: khó thích nghi chương trình học).',
      'Thay lặp "students" bằng "learners / young people / undergraduates".',
    ],
    positiveAspects: [
      'Mở bài paraphrase đề tốt, nêu ngay quan điểm.',
      'Kết luận tổng hợp được cả 2 phía và khẳng định lại quan điểm.',
    ],
  },
  corrections: [
    {
      original: 'Finally, a degree from a foreign university often gives graduates an advantage.',
      corrected: 'Finally, a degree from a foreign university often gives graduates a competitive advantage.',
      explanation: 'Thêm tính từ "competitive" — collocation chuẩn hơn trong academic writing.',
    },
    {
      original: 'students living far from home may suffer from loneliness and culture shock.',
      corrected: 'students living far from home may suffer from loneliness and culture shock.',
      explanation: 'Câu đúng — "suffer from" collocation chuẩn.',
    },
  ],
};

/** Queue AI marking mock — 2 bài chờ + 1 bài đã chấm (xem lại kết quả + override). */
export const AI_MARKING_QUEUE: AiMarkingQueueItem[] = [
  {
    id: 'aim-9001',
    studentName: 'Trần Thị Bích',
    testName: 'Mid Final Test — Writing Task 2',
    ieltsTask: IELTS_TASK_1,
    essay: ESSAY_1,
    wordCount: 289,
    submittedAt: '2026-10-30T03:20:00.000Z',
    status: 'WAITING',
    result: RESULT_1,
  },
  {
    id: 'aim-9002',
    studentName: 'Phạm Thị D',
    testName: 'Mid Final Test — Writing Task 2',
    ieltsTask: IELTS_TASK_2,
    essay: ESSAY_2,
    wordCount: 271,
    submittedAt: '2026-10-30T07:45:00.000Z',
    status: 'WAITING',
    result: RESULT_2,
  },
];
