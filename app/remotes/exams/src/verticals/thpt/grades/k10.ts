import { thptAuthoringApi, type ThptGradeDefinition } from '../definition';

/**
 * k10 — thi vào lớp 10 (purpose: `entry`).
 *
 * Bằng chứng:
 * - design §246: "k10 (Toán+Văn, +Ngoại ngữ HN — **per-province variants**)",
 *   scoring THPT "thang 10" (§230) → transform `thpt-10`.
 * - Legacy module k10 38.5k LOC (design §792); bank `online-test-v2` hiện CHỈ
 *   có `data-entry/english` (K10QuestionTypeEnum — English bank: PRONUNCIATION,
 *   STRESS, CONVERSATION, PASSAGE…; 55 keys trong S0.5 inventory). Toán/Văn
 *   nằm ở entrance-test apps → kéo về khi characterization mở rộng (S3b T3).
 * - Wizard: k10 = variant section-based của CÙNG wizard (plan §17 Step 2) →
 *   `contentEditor: 'section'`.
 * - Marketer: legacy `marketer/english` + `marketer/exam` → dimensions
 *   ['subject','exam'] trên MỘT seo-listing surface.
 */
export const k10Definition: ThptGradeDefinition = {
  grade: 'k10',
  purposes: ['entry'],
  subjects: [
    { key: 'math', name: 'Toán' },
    { key: 'literature', name: 'Ngữ văn' },
    // Legacy bank duy nhất đã có (data-entry/english) — 2 môn trên kéo về theo S3b T3.
    { key: 'english', name: 'Ngoại ngữ (Tiếng Anh)' },
  ],
  // provinces — OPEN QUESTION (plan §17 Step 1): per-province variants
  // (vd Ngoại ngữ chỉ áp với Hà Nội). Field có sẵn trong contract nhưng KHÔNG
  // tự chế dữ liệu — bật khi owner cung cấp list.
  // provinces: ['ha-noi', /* … chờ owner */],
  scoring: { transform: 'thpt-10', rules: {} },
  wizard: {
    steps: ['basicInfo', 'excelImport', 'content', 'preview', 'publishFor'],
    contentEditor: 'section',
    market: 'DOL',
    api: thptAuthoringApi('k10'),
    // excelImport: legacy k10 = validate-first — DRIFT với g12 (queue-polling,
    // design §270); quyết định reconcile CHƯA có → definition giữ step,
    // behavior chốt sau ADR (plan: "excelImport per the reconciled k10/g12
    // drift decision").
  },
  marketer: { surface: 'seo-listing', dimensions: ['subject', 'exam'] },
};
