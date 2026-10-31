// constants — port 1:1 doltech libs/domains/toeic/src/lib/data-entry/create-and-update/
// shared/utils/constants.ts + libs/modules/src/lib/toeic/utils/constants.tsx (book types)
// + libs/domains/toeic/src/lib/data-entry/shared/dropdown-options.ts (listing options).
// KHÔNG tự bịa giá trị — mỗi enum/map đối chiếu nguyên bản doltech.

/** doltech ToeicListeningPartTypeEnum — part 1-4 (Listening). */
export const ToeicListeningPartTypeEnum = {
  PART_1: 'PART_1',
  PART_2: 'PART_2',
  PART_3: 'PART_3',
  PART_4: 'PART_4',
} as const;
export type ToeicListeningPartTypeEnum =
  (typeof ToeicListeningPartTypeEnum)[keyof typeof ToeicListeningPartTypeEnum];

/** doltech ToeicReadingPartTypeEnum — part 5-7 (+ split 7_1/7_2 cho numbering). */
export const ToeicReadingPartTypeEnum = {
  PART_5: 'PART_5',
  PART_6: 'PART_6',
  PART_7: 'PART_7',
  PART_7_1: 'PART_7_1',
  PART_7_2: 'PART_7_2',
} as const;
export type ToeicReadingPartTypeEnum =
  (typeof ToeicReadingPartTypeEnum)[keyof typeof ToeicReadingPartTypeEnum];

export type ToeicPartTypeEnum = ToeicListeningPartTypeEnum | ToeicReadingPartTypeEnum;

/** doltech ToeicStepDataEntryEnum — các "step" lưu server-side khi upsert. */
export const ToeicStepDataEntryEnum = {
  INFORMATION: 'INFORMATION',
  TRANSCRIPT: 'TRANSCRIPT',
  IMPORT: 'IMPORT',
  PASSAGE: 'PASSAGE',
  CONTENT: 'CONTENT',
  PUBLISH: 'PUBLISH',
} as const;
export type ToeicStepDataEntryEnum =
  (typeof ToeicStepDataEntryEnum)[keyof typeof ToeicStepDataEntryEnum];

/** doltech ToeicLevelTypeEnum + ToeicLevelSelectOptions + ToeicLevelContent. */
export const ToeicLevelTypeEnum = {
  TOEIC_350: 'TOEIC_350',
  TOEIC_550: 'TOEIC_550',
  TOEIC_750: 'TOEIC_750',
} as const;
export type ToeicLevelTypeEnum = (typeof ToeicLevelTypeEnum)[keyof typeof ToeicLevelTypeEnum];

export const ToeicLevelSelectOptions = [
  { label: '350', value: ToeicLevelTypeEnum.TOEIC_350 },
  { label: '550', value: ToeicLevelTypeEnum.TOEIC_550 },
  { label: '750', value: ToeicLevelTypeEnum.TOEIC_750 },
] as const;

export const ToeicLevelContent: Record<ToeicLevelTypeEnum, string> = {
  [ToeicLevelTypeEnum.TOEIC_350]: 'TOEIC 350',
  [ToeicLevelTypeEnum.TOEIC_550]: 'TOEIC 550',
  [ToeicLevelTypeEnum.TOEIC_750]: 'TOEIC 750',
};

/** doltech ToeicStartQuestionNumber — số thứ tự câu đầu mỗi part (đề 200 câu). */
export const ToeicStartQuestionNumber = {
  PART_1: 1,
  PART_2: 7,
  PART_3: 32,
  PART_4: 71,
  PART_5: 101,
  PART_6: 131,
  PART_7: 147,
  PART_7_1: 147,
  PART_7_2: 176,
} as const;
export type ToeicStartQuestionNumber =
  (typeof ToeicStartQuestionNumber)[keyof typeof ToeicStartQuestionNumber];

/** doltech StatusTypeEnum — tag listing: Editing/Done/Draft. */
export const StatusTypeEnum = {
  EDITING: 'EDITING',
  DRAFT: 'DRAFT',
  PUBLISH: 'PUBLISHED',
} as const;
export type StatusTypeEnum = (typeof StatusTypeEnum)[keyof typeof StatusTypeEnum];

/** doltech PublishedForTypeEnum — "No Publish" / "For All". */
export const PublishedForTypeEnum = {
  FOR_ALL: 'ALL',
  NOBODY: 'NOBODY',
} as const;
export type PublishedForTypeEnum = (typeof PublishedForTypeEnum)[keyof typeof PublishedForTypeEnum];

/** doltech ToeicTestTypeEnum — 5 loại đề quản lý ở data-entry. */
export const ToeicTestTypeEnum = {
  LISTENING: 'LISTENING',
  READING: 'READING',
  FULL_LISTENING: 'FULL_LISTENING',
  FULL_READING: 'FULL_READING',
  FULL_TEST: 'FULL_TEST',
} as const;
export type ToeicTestTypeEnum = (typeof ToeicTestTypeEnum)[keyof typeof ToeicTestTypeEnum];

/** doltech ToeicPartContent — nhãn "PART n" (bản doltech không map 7_1/7_2 split). */
export const ToeicPartContent: Record<
  Exclude<ToeicPartTypeEnum, 'PART_7_1' | 'PART_7_2'>,
  string
> = {
  [ToeicListeningPartTypeEnum.PART_1]: 'PART 1',
  [ToeicListeningPartTypeEnum.PART_2]: 'PART 2',
  [ToeicListeningPartTypeEnum.PART_3]: 'PART 3',
  [ToeicListeningPartTypeEnum.PART_4]: 'PART 4',
  [ToeicReadingPartTypeEnum.PART_5]: 'PART 5',
  [ToeicReadingPartTypeEnum.PART_6]: 'PART 6',
  [ToeicReadingPartTypeEnum.PART_7]: 'PART 7',
};

export const TOTAL_QUESTION_TOEIC = 200;
export const TOTAL_QUESTION_TOEIC_PART_7 =
  TOTAL_QUESTION_TOEIC - ToeicStartQuestionNumber.PART_7_1 + 1;

/** doltech ToeicBookTypeEnum + ToeicBookTypeContent (modules/toeic/utils/constants.tsx). */
export const ToeicBookTypeEnum = {
  ETS: 'ETS',
  HACKER: 'HACKER',
  TOEIC_950: 'TOEIC_950',
  NEW_ECONOMY: 'NEW_ECONOMY',
  YBM: 'YBM',
  LONGMAN: 'LONGMAN',
  TOEIC_SPARTA: 'SPARTA_TOEIC',
  TOEIC_10_DAYS: 'TOEIC_10_DAYS',
  ETS_850: 'ETS_850',
} as const;
export type ToeicBookTypeEnum = (typeof ToeicBookTypeEnum)[keyof typeof ToeicBookTypeEnum];

export const ToeicBookTypeContent: Record<ToeicBookTypeEnum, string> = {
  [ToeicBookTypeEnum.ETS]: 'ETS',
  [ToeicBookTypeEnum.HACKER]: 'Hacker',
  [ToeicBookTypeEnum.TOEIC_950]: '950 TOEIC',
  [ToeicBookTypeEnum.NEW_ECONOMY]: 'New Economy',
  [ToeicBookTypeEnum.YBM]: 'YBM',
  [ToeicBookTypeEnum.LONGMAN]: 'Longman',
  [ToeicBookTypeEnum.TOEIC_SPARTA]: 'Sparta TOEIC',
  [ToeicBookTypeEnum.TOEIC_10_DAYS]: '10 days TOEIC',
  [ToeicBookTypeEnum.ETS_850]: '850 ETS',
};

export const ToeicBookTypeSelectOptions = (
  Object.keys(ToeicBookTypeContent) as ToeicBookTypeEnum[]
).map((key) => ({ label: ToeicBookTypeContent[key], value: key }));

/** doltech ToeicKnowledgeCodeEnum + Content (part 5/6/7). */
export const ToeicKnowledgeCodeEnum = {
  R_P5_TENSES: 'R_P5_TENSES',
  R_P5_WORD_FORM: 'R_P5_WORD_FORM',
  R_P5_CONJUNCTION: 'R_P5_CONJUNCTION',
  R_P5_VOCABULARY: 'R_P5_VOCABULARY',
  R_P5_GRAMMAR: 'R_P5_GRAMMAR',
  R_P6_WORD_FORM: 'R_P6_WORD_FORM',
  R_P6_VOCABULARY: 'R_P6_VOCABULARY',
  R_P6_TENSES: 'R_P6_TENSES',
  R_P6_SENTENCE_INSERTION: 'R_P6_SENTENCE_INSERTION',
  R_P6_GRAMMAR: 'R_P6_GRAMMAR',
  R_P7_MAIN_IDEA: 'R_P7_MAIN_IDEA',
  R_P7_SINGLE_DETAIL: 'R_P7_SINGLE_DETAIL',
  R_P7_MULTIPLE_DETAILS: 'R_P7_MULTIPLE_DETAILS',
} as const;
export type ToeicKnowledgeCodeEnum =
  (typeof ToeicKnowledgeCodeEnum)[keyof typeof ToeicKnowledgeCodeEnum];

export const ToeicKnowledgeCodeContent: Record<ToeicKnowledgeCodeEnum, string> = {
  [ToeicKnowledgeCodeEnum.R_P5_TENSES]: 'Tenses',
  [ToeicKnowledgeCodeEnum.R_P5_WORD_FORM]: 'Word Form',
  [ToeicKnowledgeCodeEnum.R_P5_CONJUNCTION]: 'Conjunction',
  [ToeicKnowledgeCodeEnum.R_P5_VOCABULARY]: 'Vocabulary',
  [ToeicKnowledgeCodeEnum.R_P5_GRAMMAR]: 'Grammar',
  [ToeicKnowledgeCodeEnum.R_P6_WORD_FORM]: 'Word Form',
  [ToeicKnowledgeCodeEnum.R_P6_VOCABULARY]: 'Vocabulary',
  [ToeicKnowledgeCodeEnum.R_P6_TENSES]: 'Tenses',
  [ToeicKnowledgeCodeEnum.R_P6_SENTENCE_INSERTION]: 'Sentence',
  [ToeicKnowledgeCodeEnum.R_P6_GRAMMAR]: 'Grammar',
  [ToeicKnowledgeCodeEnum.R_P7_MAIN_IDEA]: 'Main Idea',
  [ToeicKnowledgeCodeEnum.R_P7_SINGLE_DETAIL]: 'Single Detail',
  [ToeicKnowledgeCodeEnum.R_P7_MULTIPLE_DETAILS]: 'Multiple Details',
};

/** doltech ToeicPassageTemplateEnum + Content + Description (part 7 passage templates). */
export const ToeicPassageTemplateEnum = {
  DEFAULT: 'DEFAULT',
  MAIL: 'MAIL',
  WEB: 'WEB',
  CHAT: 'CHAT',
} as const;
export type ToeicPassageTemplateEnum =
  (typeof ToeicPassageTemplateEnum)[keyof typeof ToeicPassageTemplateEnum];

export const ToeicPassageTemplateContent: Record<ToeicPassageTemplateEnum, string> = {
  [ToeicPassageTemplateEnum.DEFAULT]: 'Default template',
  [ToeicPassageTemplateEnum.MAIL]: 'Mail template',
  [ToeicPassageTemplateEnum.WEB]: 'Web template',
  [ToeicPassageTemplateEnum.CHAT]: 'Chat template',
};

export const ToeicPassageTemplateDescription: Partial<Record<ToeicPassageTemplateEnum, string>> = {
  [ToeicPassageTemplateEnum.MAIL]: 'Email, Memo, Notices, Invitations',
  [ToeicPassageTemplateEnum.WEB]: 'Online Articles',
  [ToeicPassageTemplateEnum.CHAT]: 'Discussion',
};

/** doltech ToeicCreateQuestionGroupMin/Max — part 3/4 group 2-4 câu. */
export const ToeicCreateQuestionGroupMin = 2;
export const ToeicCreateQuestionGroupMax = 4;

// ---- Listing dropdown options (data-entry/shared/dropdown-options.ts) ----

export const ToeicListingLevelOptions = [
  { value: 'All', key: null },
  { value: '350', key: ToeicLevelTypeEnum.TOEIC_350 },
  { value: '550', key: ToeicLevelTypeEnum.TOEIC_550 },
  { value: '750', key: ToeicLevelTypeEnum.TOEIC_750 },
] as const;

export const ToeicListeningPartOptions = [
  { value: 'All', key: null },
  { value: 'Part 1', key: ToeicListeningPartTypeEnum.PART_1 },
  { value: 'Part 2', key: ToeicListeningPartTypeEnum.PART_2 },
  { value: 'Part 3', key: ToeicListeningPartTypeEnum.PART_3 },
  { value: 'Part 4', key: ToeicListeningPartTypeEnum.PART_4 },
] as const;

export const ToeicReadingPartOptions = [
  { value: 'All', key: null },
  { value: 'Part 5', key: ToeicReadingPartTypeEnum.PART_5 },
  { value: 'Part 6', key: ToeicReadingPartTypeEnum.PART_6 },
  { value: 'Part 7', key: ToeicReadingPartTypeEnum.PART_7 },
] as const;

export const ToeicFullPartOptions = [
  { label: 'All', value: null },
  { label: 'Part 1', value: ToeicListeningPartTypeEnum.PART_1 },
  { label: 'Part 2', value: ToeicListeningPartTypeEnum.PART_2 },
  { label: 'Part 3', value: ToeicListeningPartTypeEnum.PART_3 },
  { label: 'Part 4', value: ToeicListeningPartTypeEnum.PART_4 },
  { label: 'Part 5', value: ToeicReadingPartTypeEnum.PART_5 },
  { label: 'Part 6', value: ToeicReadingPartTypeEnum.PART_6 },
  { label: 'Part 7', value: ToeicReadingPartTypeEnum.PART_7 },
] as const;

export const ToeicPracticeTestTypeOptions = [
  { label: 'All', value: null },
  { label: 'Listening', value: ToeicTestTypeEnum.LISTENING },
  { label: 'Reading', value: ToeicTestTypeEnum.READING },
] as const;
