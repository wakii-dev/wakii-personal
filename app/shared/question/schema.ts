import { z } from 'zod';

// ─────────────────────────────────────────────────────────────────────────────
// @wakii/question — schema v1 (10 answer-semantics)
//
// Nguồn thiết kế:
//   - doltech master plan §21.1 (question-type passport) + §21.3 (shared base
//     contract ported từ legacy `question-data-model`) + S3a Task 1 Step 1–2.
//   - Mapping 281 legacy enum keys → 10 semantics: `legacy-map.ts`, sinh TỰ ĐỘNG
//     từ `question-types.inventory.json` (S0.5 characterization seed).
//
// Mỗi semantic = zod composition (base + mixins) + `rendererId` + `scorerKind`.
// Registry thay thế chuỗi switch legacy; renderer resolve theo `semantic`
// (Task 2 — registry.replace-the-legacy-switch, loud-fail thay vì silent default).
// ─────────────────────────────────────────────────────────────────────────────

// ── Base + mixins (passport §21.3 / plan S3a-T1 Step 1) ─────────────────────

export const QuestionBaseSchema = z.object({
  uuid: z.string().min(1),
  /** Legacy enum value (vd `TFN_ANSWER`) — giữ để trace ngược về legacy-map. */
  type: z.string().min(1),
  /** Semantic id — discriminator của QuestionUnion. */
  semantic: z.string(),
  marked: z.array(z.string()).default([]),
  markedForReview: z.boolean().default(false),
});

export const OptionSchema = z.object({
  key: z.string().min(1),
  content: z.unknown(),
});

/** S1/S2 — `WithMultipleOption`: options + correct (server-only) + user answers. */
export const WithMultipleOptionSchema = z.object({
  options: z.array(OptionSchema),
  /** Server-only field — stripped khỏi student payload ở API layer (plan Step 1). */
  correctOptions: z.array(z.string().min(1)),
  userAnswers: z.array(z.string()).default([]),
  maxSelectedOptions: z.number().int().positive().optional(),
});

export const BlankSchema = z.object({
  id: z.string().min(1),
  no: z.number().int().positive(),
  correctAnswer: z.string(),
  /** Tọa độ blank định vị trên ảnh (diagram/table completion). */
  x: z.number().optional(),
  y: z.number().optional(),
});

/** S5 — `WithBlanks`: Slate AST + blanks id-keyed + user answers theo blankId. */
export const WithBlanksSchema = z.object({
  /** Slate AST — contract của editor-kit (Task 2 TextBlank renderer). */
  editorValue: z.unknown(),
  blanks: z.array(BlankSchema),
  userAnswers: z
    .array(z.object({ blankId: z.string().min(1), userAnswer: z.string() }))
    .default([]),
});

/** S7 — `WithSpots`: ảnh + tọa độ điểm (drag-pair ±image). */
export const WithSpotsSchema = z.object({
  imageRef: z.string().min(1),
  spots: z.array(z.object({ id: z.string().min(1), x: z.number(), y: z.number() })),
});

/**
 * `WithBlankCorrectAnswers` (§21.3: CorrectOption{key,explanation} + value,
 * blankId-keyed) — shape chấm điểm của họ blank, port nguyên vẹn từ legacy.
 */
export const WithBlankCorrectAnswersSchema = z.array(
  z.object({
    key: z.string().min(1),
    explanation: z.string().optional(),
    blankId: z.string().min(1),
    value: z.string(),
  }),
);

// ── 10 canonical semantics (§21.1 — registry) ───────────────────────────────

export const SEMANTIC_IDS = [
  'single-choice',
  'multi-choice',
  'three-way',
  'select-per-statement',
  'text-blank',
  'select-into-blank',
  'drag-pair',
  'ordered-list',
  'record-audio',
  'categorize',
] as const;

export type SemanticId = (typeof SEMANTIC_IDS)[number];

export type ScorerKind =
  | 'exact'
  | 'exact-set'
  | 'exact-per-pair'
  | 'exact-per-item'
  | 'normalized-compare'
  | 'exact-order'
  | 'ai-grading';

export interface SemanticDef {
  /** §21.1 passport id (S1…S10) — trace về bảng mapping trong master plan. */
  passportId: string;
  description: string;
  rendererId: string;
  scorerKind: ScorerKind;
  /** Schema full-question (base + answer fields, `semantic` là literal). */
  schema: z.ZodObject;
}

const uniqueOptionKeys = (options: { key: string }[]) =>
  new Set(options.map((o) => o.key)).size === options.length;

// S1 — options[] + 1 key (radio). §21.1: "options[] + 1 key", server exact.
export const SingleChoiceQuestionSchema = QuestionBaseSchema.extend({
  semantic: z.literal('single-choice'),
  ...WithMultipleOptionSchema.shape,
}).superRefine((q, ctx) => {
  if (!uniqueOptionKeys(q.options)) {
    ctx.addIssue({ code: 'custom', message: 'option keys phải unique', path: ['options'] });
  }
  if (q.correctOptions.length !== 1) {
    ctx.addIssue({
      code: 'custom',
      message: 'single-choice đúng 1 correctOption',
      path: ['correctOptions'],
    });
  }
  if (q.userAnswers.length > 1) {
    ctx.addIssue({
      code: 'custom',
      message: 'single-choice tối đa 1 userAnswer',
      path: ['userAnswers'],
    });
  }
  const keys = new Set(q.options.map((o) => o.key));
  for (const [field, answers] of [
    ['correctOptions', q.correctOptions],
    ['userAnswers', q.userAnswers],
  ] as const) {
    for (const a of answers) {
      if (!keys.has(a)) {
        ctx.addIssue({ code: 'custom', message: `key "${a}" không có trong options`, path: [field] });
      }
    }
  }
});

// S2 — options[] + N keys ≤ maxSelected (checkbox). Server exact-set.
export const MultiChoiceQuestionSchema = QuestionBaseSchema.extend({
  semantic: z.literal('multi-choice'),
  ...WithMultipleOptionSchema.shape,
}).superRefine((q, ctx) => {
  if (!uniqueOptionKeys(q.options)) {
    ctx.addIssue({ code: 'custom', message: 'option keys phải unique', path: ['options'] });
  }
  if (q.correctOptions.length < 1) {
    ctx.addIssue({
      code: 'custom',
      message: 'multi-choice cần ≥1 correctOption',
      path: ['correctOptions'],
    });
  }
  if (q.maxSelectedOptions !== undefined && q.userAnswers.length > q.maxSelectedOptions) {
    ctx.addIssue({
      code: 'custom',
      message: `tối đa ${q.maxSelectedOptions} lựa chọn`,
      path: ['userAnswers'],
    });
  }
  const keys = new Set(q.options.map((o) => o.key));
  for (const [field, answers] of [
    ['correctOptions', q.correctOptions],
    ['userAnswers', q.userAnswers],
  ] as const) {
    for (const a of answers) {
      if (!keys.has(a)) {
        ctx.addIssue({ code: 'custom', message: `key "${a}" không có trong options`, path: [field] });
      }
    }
  }
});

// S3 — trio 3 nhãn cố định (true/false/not-given · yes/no/not-given · đúng/sai).
export const TriStateSchema = z.enum(['true', 'false', 'not-given']);
export type TriState = z.infer<typeof TriStateSchema>;

export const ThreeWayPresetsSchema = z.enum([
  'true-false-not-given',
  'yes-no-not-given',
  'correct-incorrect',
  'true-not-true',
]);
export type ThreeWayPreset = z.infer<typeof ThreeWayPresetsSchema>;

export const ThreeWayQuestionSchema = QuestionBaseSchema.extend({
  semantic: z.literal('three-way'),
  preset: ThreeWayPresetsSchema,
  /** Nhãn hiển thị từng cột (default theo preset — legacy TFN/YNN/đúng-sai). */
  labels: z
    .object({ true: z.string().min(1), false: z.string().min(1), notGiven: z.string().min(1) })
    .optional(),
  statements: z.array(z.object({ id: z.string().min(1), text: z.string() })),
  correctAnswers: z
    .array(z.object({ statementId: z.string().min(1), value: TriStateSchema }))
    .optional(),
  userAnswers: z
    .array(z.object({ statementId: z.string().min(1), value: TriStateSchema }))
    .default([]),
}).superRefine((q, ctx) => {
  const ids = new Set(q.statements.map((s) => s.id));
  if (ids.size !== q.statements.length) {
    ctx.addIssue({ code: 'custom', message: 'statement ids phải unique', path: ['statements'] });
  }
  for (const [field, answers] of [
    ['correctAnswers', q.correctAnswers],
    ['userAnswers', q.userAnswers],
  ] as const) {
    for (const a of answers ?? []) {
      if (!ids.has(a.statementId)) {
        ctx.addIssue({
          code: 'custom',
          message: `statementId "${a.statementId}" không tồn tại`,
          path: [field],
        });
      }
    }
  }
});

// S4 — matching family: N statements × option list, mỗi statement 1 option.
export const SelectPerStatementQuestionSchema = QuestionBaseSchema.extend({
  semantic: z.literal('select-per-statement'),
  statements: z.array(z.object({ id: z.string().min(1), text: z.string() })),
  options: z.array(OptionSchema),
  correctAnswers: z
    .array(z.object({ statementId: z.string().min(1), optionKey: z.string().min(1) }))
    .optional(),
  userAnswers: z
    .array(z.object({ statementId: z.string().min(1), optionKey: z.string().min(1) }))
    .default([]),
  /** false = 1 option dùng cho nhiều statements (matching heading cho phép reuse). */
  allowReuse: z.boolean().default(true),
}).superRefine((q, ctx) => {
  if (!uniqueOptionKeys(q.options)) {
    ctx.addIssue({ code: 'custom', message: 'option keys phải unique', path: ['options'] });
  }
  const statementIds = new Set(q.statements.map((s) => s.id));
  const optionKeys = new Set(q.options.map((o) => o.key));
  if (!q.allowReuse && q.userAnswers.length > 1) {
    const used = new Set(q.userAnswers.map((a) => a.optionKey));
    if (used.size !== q.userAnswers.length) {
      ctx.addIssue({
        code: 'custom',
        message: 'allowReuse=false nhưng có option dùng 2 lần',
        path: ['userAnswers'],
      });
    }
  }
  for (const [field, answers] of [
    ['correctAnswers', q.correctAnswers],
    ['userAnswers', q.userAnswers],
  ] as const) {
    for (const a of answers ?? []) {
      if (!statementIds.has(a.statementId)) {
        ctx.addIssue({
          code: 'custom',
          message: `statementId "${a.statementId}" không tồn tại`,
          path: [field],
        });
      }
      if (!optionKeys.has(a.optionKey)) {
        ctx.addIssue({
          code: 'custom',
          message: `optionKey "${a.optionKey}" không có trong options`,
          path: [field],
        });
      }
    }
  }
});

// S5 — họ blank (≥8 shape legacy gộp lại): typed text theo blankId.
// Variant (essay/dictation/math/…) nằm ở legacy-map; schema thống nhất id-keyed.
export const TextBlankQuestionSchema = QuestionBaseSchema.extend({
  semantic: z.literal('text-blank'),
  ...WithBlanksSchema.shape,
}).superRefine((q, ctx) => {
  const blankIds = new Set(q.blanks.map((b) => b.id));
  if (blankIds.size !== q.blanks.length) {
    ctx.addIssue({ code: 'custom', message: 'blank ids phải unique', path: ['blanks'] });
  }
  const nos = new Set(q.blanks.map((b) => b.no));
  if (nos.size !== q.blanks.length) {
    ctx.addIssue({ code: 'custom', message: 'blank numbers phải unique', path: ['blanks'] });
  }
  for (const a of q.userAnswers) {
    if (!blankIds.has(a.blankId)) {
      ctx.addIssue({
        code: 'custom',
        message: `blankId "${a.blankId}" không tồn tại`,
        path: ['userAnswers'],
      });
    }
  }
});

// S6 — option bank kéo/chọn vào blanks (NOTE_COMPLETION_WITH_HINT, MATCHING_DRAG_DROP_V2).
export const SelectIntoBlankQuestionSchema = QuestionBaseSchema.extend({
  semantic: z.literal('select-into-blank'),
  blanks: z.array(z.object({ id: z.string().min(1), no: z.number().int().positive() })),
  options: z.array(OptionSchema),
  correctAnswers: z
    .array(z.object({ blankId: z.string().min(1), optionKey: z.string().min(1) }))
    .optional(),
  userAnswers: z
    .array(z.object({ blankId: z.string().min(1), optionKey: z.string().min(1) }))
    .default([]),
}).superRefine((q, ctx) => {
  const blankIds = new Set(q.blanks.map((b) => b.id));
  if (blankIds.size !== q.blanks.length) {
    ctx.addIssue({ code: 'custom', message: 'blank ids phải unique', path: ['blanks'] });
  }
  if (!uniqueOptionKeys(q.options)) {
    ctx.addIssue({ code: 'custom', message: 'option keys phải unique', path: ['options'] });
  }
  const blankSet = new Set(q.blanks.map((b) => b.id));
  const optionKeys = new Set(q.options.map((o) => o.key));
  for (const [field, answers] of [
    ['correctAnswers', q.correctAnswers],
    ['userAnswers', q.userAnswers],
  ] as const) {
    for (const a of answers ?? []) {
      if (!blankSet.has(a.blankId)) {
        ctx.addIssue({
          code: 'custom',
          message: `blankId "${a.blankId}" không tồn tại`,
          path: [field],
        });
      }
      if (!optionKeys.has(a.optionKey)) {
        ctx.addIssue({
          code: 'custom',
          message: `optionKey "${a.optionKey}" không có trong options`,
          path: [field],
        });
      }
    }
  }
});

// S7 — drag-pair (±image): spots(x,y) × options (DRAG_IN/OUT, VOCAB_LABELING).
export const DragPairQuestionSchema = QuestionBaseSchema.extend({
  semantic: z.literal('drag-pair'),
  ...WithSpotsSchema.shape,
  options: z.array(OptionSchema),
  correctAnswers: z
    .array(z.object({ spotId: z.string().min(1), optionKey: z.string().min(1) }))
    .optional(),
  userAnswers: z
    .array(z.object({ spotId: z.string().min(1), optionKey: z.string().min(1) }))
    .default([]),
}).superRefine((q, ctx) => {
  const spotIds = new Set(q.spots.map((s) => s.id));
  if (spotIds.size !== q.spots.length) {
    ctx.addIssue({ code: 'custom', message: 'spot ids phải unique', path: ['spots'] });
  }
  if (!uniqueOptionKeys(q.options)) {
    ctx.addIssue({ code: 'custom', message: 'option keys phải unique', path: ['options'] });
  }
  const optionKeys = new Set(q.options.map((o) => o.key));
  for (const [field, answers] of [
    ['correctAnswers', q.correctAnswers],
    ['userAnswers', q.userAnswers],
  ] as const) {
    for (const a of answers ?? []) {
      if (!spotIds.has(a.spotId)) {
        ctx.addIssue({ code: 'custom', message: `spotId "${a.spotId}" không tồn tại`, path: [field] });
      }
      if (!optionKeys.has(a.optionKey)) {
        ctx.addIssue({
          code: 'custom',
          message: `optionKey "${a.optionKey}" không có trong options`,
          path: [field],
        });
      }
    }
  }
});

// S8 — ordered-list: sequence of keys (REORDER, arrangement, word-scramble).
export const OrderedListQuestionSchema = QuestionBaseSchema.extend({
  semantic: z.literal('ordered-list'),
  items: z.array(z.object({ key: z.string().min(1), content: z.unknown() })),
  correctSequence: z.array(z.string().min(1)).optional(),
  userSequence: z.array(z.string()).default([]),
  /** §21.1: "exact order (or kendall partial per config)". */
  partialScoring: z.enum(['exact', 'kendall']).default('exact'),
}).superRefine((q, ctx) => {
  const keys = q.items.map((i) => i.key);
  if (new Set(keys).size !== keys.length) {
    ctx.addIssue({ code: 'custom', message: 'item keys phải unique', path: ['items'] });
  }
  const keySet = new Set(keys);
  for (const [field, seq] of [
    ['correctSequence', q.correctSequence],
    ['userSequence', q.userSequence],
  ] as const) {
    if (!seq) continue;
    if (new Set(seq).size !== seq.length) {
      ctx.addIssue({ code: 'custom', message: 'sequence có key trùng', path: [field] });
    }
    for (const k of seq) {
      if (!keySet.has(k)) {
        ctx.addIssue({ code: 'custom', message: `key "${k}" không có trong items`, path: [field] });
      }
    }
  }
});

// S9 — record-audio + AI subscores (speaking family). Scoring: ai-grading;
// correctPercent chỉ là UX flag client — server authoritative (split-brain fix §R3).
export const RecordAudioQuestionSchema = QuestionBaseSchema.extend({
  semantic: z.literal('record-audio'),
  promptRef: z.string().optional(),
  minDurationSec: z.number().nonnegative().optional(),
  maxDurationSec: z.number().positive().optional(),
  userAudioRef: z.string().optional(),
  aiSubscores: z.record(z.string(), z.number()).optional(),
  passThresholdPercent: z.number().min(0).max(100).optional(),
}).superRefine((q, ctx) => {
  if (
    q.minDurationSec !== undefined &&
    q.maxDurationSec !== undefined &&
    q.minDurationSec > q.maxDurationSec
  ) {
    ctx.addIssue({
      code: 'custom',
      message: 'minDurationSec > maxDurationSec',
      path: ['maxDurationSec'],
    });
  }
});

// S10 — categorize: item → categoryId (VOCAB_CATEGORIZE).
export const CategorizeQuestionSchema = QuestionBaseSchema.extend({
  semantic: z.literal('categorize'),
  categories: z.array(z.object({ id: z.string().min(1), name: z.string().min(1) })),
  items: z.array(z.object({ id: z.string().min(1), content: z.unknown() })),
  correctAssignments: z
    .array(z.object({ itemId: z.string().min(1), categoryId: z.string().min(1) }))
    .optional(),
  userAssignments: z
    .array(z.object({ itemId: z.string().min(1), categoryId: z.string().min(1) }))
    .default([]),
}).superRefine((q, ctx) => {
  const categoryIds = new Set(q.categories.map((c) => c.id));
  const itemIds = new Set(q.items.map((i) => i.id));
  if (categoryIds.size !== q.categories.length) {
    ctx.addIssue({ code: 'custom', message: 'category ids phải unique', path: ['categories'] });
  }
  if (itemIds.size !== q.items.length) {
    ctx.addIssue({ code: 'custom', message: 'item ids phải unique', path: ['items'] });
  }
  for (const [field, assignments] of [
    ['correctAssignments', q.correctAssignments],
    ['userAssignments', q.userAssignments],
  ] as const) {
    for (const a of assignments ?? []) {
      if (!itemIds.has(a.itemId)) {
        ctx.addIssue({
          code: 'custom',
          message: `itemId "${a.itemId}" không tồn tại`,
          path: [field],
        });
      }
      if (!categoryIds.has(a.categoryId)) {
        ctx.addIssue({
          code: 'custom',
          message: `categoryId "${a.categoryId}" không tồn tại`,
          path: [field],
        });
      }
    }
  }
});

// ── Registry ────────────────────────────────────────────────────────────────

export const SEMANTICS: Record<SemanticId, SemanticDef> = {
  'single-choice': {
    passportId: 'S1',
    description: 'options[] + 1 key — radio (CircleText-style)',
    rendererId: 'single-choice',
    scorerKind: 'exact',
    schema: SingleChoiceQuestionSchema,
  },
  'multi-choice': {
    passportId: 'S2',
    description: 'options[] + N keys ≤ maxSelected — checkbox',
    rendererId: 'multi-choice',
    scorerKind: 'exact-set',
    schema: MultiChoiceQuestionSchema,
  },
  'three-way': {
    passportId: 'S3',
    description: 'true/false/not-given · yes/no/not-given · đúng/sai — 3-radio trio',
    rendererId: 'three-way',
    scorerKind: 'exact',
    schema: ThreeWayQuestionSchema,
  },
  'select-per-statement': {
    passportId: 'S4',
    description: 'matching family — N statements × option list',
    rendererId: 'select-per-statement',
    scorerKind: 'exact-per-pair',
    schema: SelectPerStatementQuestionSchema,
  },
  'text-blank': {
    passportId: 'S5',
    description: 'blanks[] id-keyed + userAnswers — Slate blank plugin (view)',
    rendererId: 'text-blank',
    scorerKind: 'normalized-compare',
    schema: TextBlankQuestionSchema,
  },
  'select-into-blank': {
    passportId: 'S6',
    description: 'blanks[] + options bank — dnd / dropdown per blank',
    rendererId: 'select-into-blank',
    scorerKind: 'exact',
    schema: SelectIntoBlankQuestionSchema,
  },
  'drag-pair': {
    passportId: 'S7',
    description: 'spots(x,y on image) hoặc list × options — @dnd-kit / tap-select',
    rendererId: 'drag-pair',
    scorerKind: 'exact',
    schema: DragPairQuestionSchema,
  },
  'ordered-list': {
    passportId: 'S8',
    description: 'sequence of keys — dnd-sortable / word-tiles',
    rendererId: 'ordered-list',
    scorerKind: 'exact-order',
    schema: OrderedListQuestionSchema,
  },
  'record-audio': {
    passportId: 'S9',
    description: 'speech file + AI subscores — recorder + WS stream',
    rendererId: 'record-audio',
    scorerKind: 'ai-grading',
    schema: RecordAudioQuestionSchema,
  },
  categorize: {
    passportId: 'S10',
    description: 'item → categoryId — drag-to-bucket',
    rendererId: 'categorize',
    scorerKind: 'exact-per-item',
    schema: CategorizeQuestionSchema,
  },
} as const;

export const SEMANTIC_LIST = Object.values(SEMANTICS);

/** Tuple 10 schemas — đầu vào của discriminated union. */
export const QUESTION_SCHEMAS = [
  SingleChoiceQuestionSchema,
  MultiChoiceQuestionSchema,
  ThreeWayQuestionSchema,
  SelectPerStatementQuestionSchema,
  TextBlankQuestionSchema,
  SelectIntoBlankQuestionSchema,
  DragPairQuestionSchema,
  OrderedListQuestionSchema,
  RecordAudioQuestionSchema,
  CategorizeQuestionSchema,
] as const;

/** Union toàn bộ 10 semantics — validate mọi question qua 1 entry point. */
export const QuestionUnionSchema = z.discriminatedUnion('semantic', QUESTION_SCHEMAS);
export type AnyQuestion = z.infer<typeof QuestionUnionSchema>;
export type SingleChoiceQuestion = z.infer<typeof SingleChoiceQuestionSchema>;
export type MultiChoiceQuestion = z.infer<typeof MultiChoiceQuestionSchema>;
export type ThreeWayQuestion = z.infer<typeof ThreeWayQuestionSchema>;
export type SelectPerStatementQuestion = z.infer<typeof SelectPerStatementQuestionSchema>;
export type TextBlankQuestion = z.infer<typeof TextBlankQuestionSchema>;
export type SelectIntoBlankQuestion = z.infer<typeof SelectIntoBlankQuestionSchema>;
export type DragPairQuestion = z.infer<typeof DragPairQuestionSchema>;
export type OrderedListQuestion = z.infer<typeof OrderedListQuestionSchema>;
export type RecordAudioQuestion = z.infer<typeof RecordAudioQuestionSchema>;
export type CategorizeQuestion = z.infer<typeof CategorizeQuestionSchema>;

// ── Runtime helpers ─────────────────────────────────────────────────────────

export function getSemantic(id: SemanticId): SemanticDef {
  const def = SEMANTICS[id];
  if (!def) throw new Error(`không có semantic "${id}"`); // loud — khác legacy silent default
  return def;
}

/** Parse + validate full question theo semantic của nó. Throw ZodError nếu sai. */
export function parseQuestion(input: unknown): AnyQuestion {
  return QuestionUnionSchema.parse(input);
}

/** Non-throwing validate — dùng ở boundary (API payload, excel import, preview). */
export function isQuestionValid(input: unknown): boolean {
  return QuestionUnionSchema.safeParse(input).success;
}
