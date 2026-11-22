import { z } from 'zod';

// ─────────────────────────────────────────────────────────────────────────────
// @wakii/question — base + mixins (passport §21.3 / plan S3a-T1 Step 1)
//
// Nguồn thiết kế: doltech master plan §21.3 (shared base contract ported từ
// legacy `question-data-model`). Mixin là zod object thuần — semantic compose
// bằng `.extend({...Mixin.shape})` trong `../semantics.ts`.
// ─────────────────────────────────────────────────────────────────────────────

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
