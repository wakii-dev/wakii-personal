import { z } from 'zod';

// ─────────────────────────────────────────────────────────────────────────────
// @wakii/question-editor — WizardConfig (S3a-T3 Step 1)
//
// Hợp đồng config-driven wizard (deep-read §3.9: MỌI legacy type đã implement
// cùng 1 StepHeader wizard — basicInfo → import? → content | selectExisting →
// preview → publishFor). 1 config thay ~670 cây page copy-paste: `steps[]` +
// `contentEditor` + api map. Bốn thứ KHÔNG unified (giữ là engine capability,
// không phải config — §3.9): speaking avatar-audio prompt model, writing
// sample-response model, entity GRAPHS (SAT 3-tier vs g12 flat vs TOEIC book),
// và per-type API services với market routing — `market` chỉ là prop-set
// (1 component set, 3 props — deep-read proof), KHÔNG phải component tree.
//
// Mở rộng v1 (ADR-0019 — docs/adr/0019-authoring-review-and-import-drift.md):
//   reviewMode      — 'required' (mặc định, governance mới) | 'legacy-import'
//                     (content migrate: publish → approved, không review).
//   excelImportMode — 'validate' (k10: validate inline, sạch mới import) |
//                     'queue' (g12: upload → job → poll). CẢ HAI hành vi
//                     legacy sống sau config tới khi drift decision chốt
//                     (S0.5 drift-findings artifact — characterization workspace).
// ─────────────────────────────────────────────────────────────────────────────

export const WIZARD_STEPS = [
  'basicInfo',
  'excelImport',
  'content',
  'selectExisting',
  'preview',
  'publishFor',
] as const;

export type WizardStep = (typeof WIZARD_STEPS)[number];

export type ContentEditorKind = 'flat' | 'section' | 'speaking' | 'writing' | 'assembler';

/** Legacy MarketEnum — 1 component set, 3 prop-sets (deep-read §3.9 proof). */
export type Market = 'DOL' | 'GLOBAL' | 'CHINA';

export type ReviewMode = 'required' | 'legacy-import';

export type ExcelImportMode = 'validate' | 'queue';

/**
 * Api map — 4 endpoint bắt buộc theo hợp đồng legacy (mọi type đã implement
 * create/update/publish/detail). Các key còn lại là endpoint governance +
 * import + lock + history của v1: method tương ứng throw loud nếu config
 * không khai URL (không bao giờ im lặng gọi nhầm endpoint khác).
 */
export const WizardApiMapSchema = z.object({
  create: z.string().min(1),
  update: z.string().min(1),
  publish: z.string().min(1),
  detail: z.string().min(1),
  // Governance (ADR-0019)
  submitReview: z.string().optional(),
  approve: z.string().optional(),
  reject: z.string().optional(),
  // Excel import (mode 'queue' yêu cầu importStatus)
  importExcel: z.string().optional(),
  importStatus: z.string().optional(),
  // Edit-conflict lock (single-user resource tracking)
  lock: z.string().optional(),
  unlock: z.string().optional(),
  heartbeat: z.string().optional(),
  // Revision history
  history: z.string().optional(),
  // selectExisting / assembler — valid-for-pick search
  search: z.string().optional(),
});

export const WizardConfigSchema = z
  .object({
    steps: z.array(z.enum(WIZARD_STEPS)).min(1),
    contentEditor: z.enum(['flat', 'section', 'speaking', 'writing', 'assembler']),
    market: z.enum(['DOL', 'GLOBAL', 'CHINA']).optional(),
    api: WizardApiMapSchema,
    reviewMode: z.enum(['required', 'legacy-import']).default('required').optional(),
    excelImportMode: z.enum(['validate', 'queue']).default('validate').optional(),
    /** Autosave interval (ms) — Simulation B: 15s mặc định. Fail → giữ local + cảnh báo. */
    autosaveMs: z.number().int().positive().optional(),
  })
  .superRefine((cfg, ctx) => {
    if (new Set(cfg.steps).size !== cfg.steps.length) {
      ctx.addIssue({ code: 'custom', message: 'steps không được trùng', path: ['steps'] });
    }
    if (cfg.excelImportMode === 'queue' && !cfg.api.importStatus) {
      ctx.addIssue({
        code: 'custom',
        message: "excelImportMode 'queue' yêu cầu api.importStatus (poll job)",
        path: ['api', 'importStatus'],
      });
    }
    // LƯU Ý: URL governance (submitReview/approve/…) KHÔNG bắt buộc ở schema —
    // transport in-memory (demo/test) không cần URL. HTTP transport thiếu URL
    // cho action được gọi → throw loud ở `createHttpWizardApi` (không gọi nhầm).
  });

export type WizardConfig = z.input<typeof WizardConfigSchema>;
/** Config SAU defaults — kiểu runtime mà wizard dùng (reviewMode/excelImportMode luôn có). */
export type ResolvedWizardConfig = z.output<typeof WizardConfigSchema>;

/** Parse + áp defaults — throw ZodError nếu config sai (loud, không default câm). */
export function parseWizardConfig(input: unknown): ResolvedWizardConfig {
  return WizardConfigSchema.parse(input);
}

/** BasicInfo fields — phần đầu chung của mọi type (literal clone legacy). */
export const BasicInfoSchema = z.object({
  title: z.string().min(1),
  description: z.string().default(''),
  skill: z.enum(['reading', 'listening', 'writing', 'speaking']).default('reading'),
  /** Phút — 0 = không giới hạn. */
  durationMinutes: z.number().int().nonnegative().default(0),
  level: z.string().default(''),
});
export type BasicInfo = z.output<typeof BasicInfoSchema>;

/**
 * Step order mặc định theo vertical/skill — Simulation B: ielts reading =
 * [basicInfo, content, preview, publishFor]; thêm excelImport khi cần import
 * hàng loạt; selectExisting thay content khi soạn bằng ghép câu có sẵn.
 */
export function defaultStepsFor(opts: {
  hasImport?: boolean;
  pickExisting?: boolean;
}): WizardStep[] {
  const steps: WizardStep[] = ['basicInfo'];
  if (opts.hasImport) steps.push('excelImport');
  steps.push(opts.pickExisting ? 'selectExisting' : 'content');
  steps.push('preview', 'publishFor');
  return steps;
}

export const IELTS_READING_CONFIG: WizardConfig = {
  steps: defaultStepsFor({ hasImport: true }),
  contentEditor: 'section',
  market: 'DOL',
  reviewMode: 'required',
  excelImportMode: 'validate',
  // Authoring API = future contracts/exams authoring surface trên exams-svc
  // (prefix /api/exams — gateway pass-through, cùng họ /v1/forms hiện có).
  api: {
    create: '/api/exams/v1/authoring/sections',
    update: '/api/exams/v1/authoring/sections/:id/setup/save',
    publish: '/api/exams/v1/authoring/sections/:id/publish',
    detail: '/api/exams/v1/authoring/sections/:id',
    submitReview: '/api/exams/v1/authoring/sections/:id/submit-review',
    approve: '/api/exams/v1/authoring/sections/:id/approve',
    reject: '/api/exams/v1/authoring/sections/:id/reject',
    importExcel: '/api/exams/v1/authoring/import',
    importStatus: '/api/exams/v1/authoring/import/:jobId',
    lock: '/api/exams/v1/authoring/sections/:id/lock',
    unlock: '/api/exams/v1/authoring/sections/:id/lock',
    heartbeat: '/api/exams/v1/authoring/sections/:id/lock/heartbeat',
    history: '/api/exams/v1/authoring/sections/:id/revisions',
    search: '/api/exams/v1/authoring/questions',
  },
  autosaveMs: 15_000,
};
