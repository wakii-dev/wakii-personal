// ─────────────────────────────────────────────────────────────────────────────
// Slice 3b T1 (WAKII-MASTER-PLAN.md §17 Task 1) — ThptGradeDefinition:
// THE ONE config mỗi grade THPT cung cấp cho shared core.
//
// Deep-read proof (§17 preamble + design §862): 5 grade-banks legacy
// (k10/k12/g12/hsa/sat ≈ 216k LOC THPT) là MỘT shape đóng dấu 5 lần
// (landing + marketer + data-entry + do-test) → extract core MỘT lần, config
// theo grade. Engine/wizard/renderer/scorer dùng chung — KHÔNG có `if (grade)`
// trong code, mọi khác biệt nằm ở definition này (cùng tinh thần loud-fail
// registry của @wakii/question).
//
// Contract-first: JSON Schema là nguồn sự thật
// (contracts/exams/schemas/thpt-grade.schema.json) — zod mirror dưới đây phải
// khớp; golden test validate cả 4 definition qua JSON Schema (definition.spec).
// ─────────────────────────────────────────────────────────────────────────────
import { z } from 'zod';

// ── WizardConfig — mirror cấu trúc của @wakii/question-editor (S3a T3) ──────
// Gói question-editor đang triển khai song song (worktree khác), chưa merge
// vào branch này → mirror structural tại đây. Khi gói land: xóa mirror,
// import lại type — `wizard: WizardConfig` là seam đã thoả thuận trong plan.
// Mọi legacy type đã cùng wizard contract (StepHeader: basicInfo → import? →
// content | selectExisting → preview → publishFor — design §270).

export const WIZARD_STEPS = [
  'basicInfo',
  'excelImport',
  'content',
  'selectExisting',
  'preview',
  'publishFor',
] as const;
export type WizardStep = (typeof WIZARD_STEPS)[number];

export const CONTENT_EDITORS = ['flat', 'section', 'speaking', 'writing', 'assembler'] as const;
export type ContentEditor = (typeof CONTENT_EDITORS)[number];

export const MARKETS = ['DOL', 'GLOBAL', 'CHINA'] as const;
export type Market = (typeof MARKETS)[number];

export type WizardConfig = {
  steps: WizardStep[];
  contentEditor: ContentEditor;
  /** Legacy MarketEnum — THPT chỉ có trees dưới pages/admin → 'DOL'. */
  market?: Market;
  /**
   * SEAM: authoring API chưa có contract (seed `valid-for-pick`, design §268)
   * — path là placeholder theo vertical, chốt lại khi contracts/exams
   * authoring land (task S3a T3).
   */
  api: { create: string; update: string; publish: string; detail: string };
};

export const WizardConfigSchema = z.object({
  steps: z.array(z.enum(WIZARD_STEPS)).min(1),
  contentEditor: z.enum(CONTENT_EDITORS),
  market: z.enum(MARKETS).optional(),
  api: z.object({
    create: z.string().min(1),
    update: z.string().min(1),
    publish: z.string().min(1),
    detail: z.string().min(1),
  }),
});

// ── Marketer — MỘT SEO surface parameterized (§17 Step 3) ───────────────────
// Legacy copy-paste `ExamTestSEOManagementListing` gần-đuplicate per type AND
// per university (hsa) — design §667 gộp thành một surface duy nhất.

export const MARKETER_SURFACES = ['seo-listing'] as const;
export type MarketerSurface = (typeof MARKETER_SURFACES)[number];

export const MARKETER_DIMENSIONS = ['subject', 'exam', 'testType', 'university', 'province'] as const;
export type MarketerDimension = (typeof MARKETER_DIMENSIONS)[number];

export type MarketerConfig = {
  surface: MarketerSurface;
  dimensions: MarketerDimension[];
};

// ── Grade identity + purposes + scoring ─────────────────────────────────────

export const THPT_GRADE_IDS = ['k10', 'k12', 'g12', 'hsa'] as const;
export type ThptGradeId = (typeof THPT_GRADE_IDS)[number];

/** §230: entry (thi vào 10) · graduation (tốt nghiệp THPT) · aptitude (HSA). */
export const THPT_PURPOSES = ['entry', 'graduation', 'aptitude'] as const;
export type ThptPurpose = (typeof THPT_PURPOSES)[number];

/**
 * §17: `scoring.transform` — 'thpt-10' (thang điểm 10) | 'quy-doi' (quy đổi
 * per-university, hsa) — design §230 "thang 10 / quy đổi". Rules do THE ONE
 * scorer của exams-svc evaluate (`scoring/engine.ts`): applyTransform trả
 * `scaled: null` cho vertical chưa port — THPT transforms port theo đúng vòng
 * golden-master (S0.5 snapshots mở rộng vào các grade trước, Appendix A).
 */
export const THPT_TRANSFORM_IDS = ['thpt-10', 'quy-doi'] as const;
export type ThptTransformId = (typeof THPT_TRANSFORM_IDS)[number];

// ── ThptGradeDefinition ──────────────────────────────────────────────────────

export type ThptGradeDefinition = {
  grade: ThptGradeId;
  purposes: ThptPurpose[];
  subjects: Array<{ key: string; name: string; semanticOverrides?: string[] }>;
  /** k10 per-province variants — OPEN QUESTION (§17 Step 1): list từ owner. */
  provinces?: string[];
  /** hsa per-university dimension (§17 Step 3) — đối xứng `provinces` của k10. */
  universities?: string[];
  scoring: { transform: ThptTransformId; rules: unknown };
  wizard: WizardConfig;
  marketer?: MarketerConfig;
};

export const ThptGradeDefinitionSchema = z.object({
  grade: z.enum(THPT_GRADE_IDS),
  purposes: z.array(z.enum(THPT_PURPOSES)).min(1),
  subjects: z
    .array(
      z.object({
        key: z.string().min(1),
        name: z.string().min(1),
        semanticOverrides: z.array(z.string().min(1)).optional(),
      }),
    )
    .min(1),
  provinces: z.array(z.string().min(1)).optional(),
  universities: z.array(z.string().min(1)).optional(),
  scoring: z.object({
    transform: z.enum(THPT_TRANSFORM_IDS),
    rules: z.unknown(),
  }),
  wizard: WizardConfigSchema,
  marketer: z
    .object({
      surface: z.enum(MARKETER_SURFACES),
      dimensions: z.array(z.enum(MARKETER_DIMENSIONS)).min(1),
    })
    .optional(),
});

// ── Registry — loud-fail, không silent-default (khác legacy) ────────────────

const definitions = new Map<ThptGradeId, ThptGradeDefinition>();

/** Đăng ký 1 grade definition — def sai contract thì throw ngay lúc boot. */
export function registerGradeDefinition(def: ThptGradeDefinition): void {
  ThptGradeDefinitionSchema.parse(def);
  definitions.set(def.grade, def);
}

/** Lấy definition theo grade — thiếu thì throw loud (registry chưa boot?). */
export function getGradeDefinition(grade: ThptGradeId): ThptGradeDefinition {
  const def = definitions.get(grade);
  if (!def) {
    throw new Error(`no THPT grade definition for "${grade}" — đăng ký trong ./index.ts`);
  }
  return def;
}

/** Danh sách grade đã đăng ký — test dùng để assert đủ 4/4. */
export function registeredThptGrades(): ThptGradeId[] {
  return [...definitions.keys()].sort();
}

// ── Helper chung cho các grade file ─────────────────────────────────────────

/**
 * Placeholder api map theo vertical — SEAM (xem WizardConfig.api): path thật
 * chốt theo contracts/exams authoring khi land; đổi 4 đường dẫn này, không
 * đổi từng grade file.
 */
export function thptAuthoringApi(grade: ThptGradeId): WizardConfig['api'] {
  const base = `/v1/exams/authoring/${grade}/tests`;
  return { create: base, update: `${base}/:id`, publish: `${base}/:id/publish`, detail: `${base}/:id` };
}
