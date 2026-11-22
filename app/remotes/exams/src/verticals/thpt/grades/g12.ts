import { thptAuthoringApi, type ThptGradeDefinition } from '../definition';

/**
 * g12 — bank đề theo môn, định hướng thi tốt nghiệp THPT (purpose:
 * `graduation`). REFERENCE grade của §17: "g12 = test-first + flat list;
 * các môn chỉ khác `type` + taxonomy" (plan Step 2) → `contentEditor: 'flat'`.
 *
 * Bằng chứng:
 * - G12CoursesEnum + trees `pages/admin/g12/{data-entry,marketer}/{subject}`:
 *   **11 môn** (plan comment ghi "g12: 13 subjects" — legacy tree chỉ có 11;
 *   điều chỉnh theo bằng chứng, chờ characterization S3b T3 confirm trước khi
 *   port — Appendix A).
 * - G12TestTypeEnum MIDDLE_TEST / FINAL_TEST (giữa kỳ / cuối kỳ) +
 *   GRADE_OPTIONS 10/11/12 — bank dùng cho cả năm học.
 * - Format thi tốt nghiệp THPT từ 2025 có dạng đúng/sai (design §246) —
 *   semantics MỚI (true/false-with-reasoning + math) land ở S3b T2, không làm
 *   definition này đổi shape.
 * - Label swap legacy G12CourseSubjectNameMapping (CIVIC_EDUCATION ↔
 *   'Nông Nghiệp', AGRICULTURAL_TECHNOLOGY ↔ 'GD Kinh Tế - Pháp Luật') — dùng
 *   tên chuẩn, giữ key theo thư mục legacy (như k12).
 */
export const g12Definition: ThptGradeDefinition = {
  grade: 'g12',
  purposes: ['graduation'],
  subjects: [
    { key: 'math', name: 'Toán' },
    { key: 'english', name: 'Tiếng Anh' },
    { key: 'physics', name: 'Vật Lý' },
    { key: 'chemistry', name: 'Hoá' },
    { key: 'biology', name: 'Sinh' },
    { key: 'geography', name: 'Địa Lý' },
    { key: 'history', name: 'Lịch Sử' },
    { key: 'informatics', name: 'Tin học' },
    { key: 'agricultural-technology', name: 'Công nghệ (Nông nghiệp)' },
    { key: 'industrial-technology', name: 'Công nghệ (Công nghiệp)' },
    { key: 'civic-education', name: 'Giáo dục công dân' },
  ],
  scoring: { transform: 'thpt-10', rules: {} },
  wizard: {
    steps: ['basicInfo', 'excelImport', 'content', 'preview', 'publishFor'],
    contentEditor: 'flat',
    market: 'DOL',
    api: thptAuthoringApi('g12'),
    // excelImport legacy g12 = queue-polling (drift với k10 validate-first —
    // design §270) — behavior chốt sau ADR reconcile, như k10.
  },
  marketer: { surface: 'seo-listing', dimensions: ['subject'] },
};
