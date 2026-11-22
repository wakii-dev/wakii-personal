import { thptAuthoringApi, type ThptGradeDefinition } from '../definition';

/**
 * k12 — practice bank theo môn, lớp 10–12 (purpose: `graduation` — phục vụ ôn
 * thi tốt nghiệp THPT; test types legacy: OFFICIAL / ILLUSTRATION / PRACTICE /
 * REFERENCE / REVISE / DOL_RELEASE — K12TestTypeEnum).
 *
 * Bằng chứng:
 * - 11 subject dirs `pages/admin/k12/data-entry/{subject}` + `marketer/{subject}`
 *   — trùng khớp K12OtherCoursesEnum (cùng hệ 11 môn với g12; trees k12/g12 là
 *   twins: cùng UI components DragDivider/QuestionNumberHeader…).
 * - Legacy module k12 56.4k LOC — module K12 LỚN NHẤT (design §792) và CHƯA
 *   được deep-read như English core → characterization MỞ RỘNG vào k12 PHẢI
 *   green TRƯỚC khi port (Appendix A + §17 preamble — precondition S3b T3-1).
 * - Tên 3 môn công nghệ/GDCD: dùng tên chuẩn chương trình 2018 — legacy
 *   `K12OtherCoursesEnum` kế thừa label swap của G12CourseSubjectNameMapping
 *   (CIVIC_EDUCATION ↔ 'Nông Nghiệp', AGRICULTURAL_TECHNOLOGY ↔ 'GD Kinh Tế -
 *   Pháp Luật') — sửa theo nghĩa, giữ key theo thư mục legacy.
 * - K12 còn có Math/Informatics question types riêng (MathQuestionTypeEnum,
 *   K12InformaticsTypeEnum) → `semanticOverrides` bật theo subject khi
 *   characterization confirm (hiện chưa grade nào cần — schema có sẵn).
 */
export const k12Definition: ThptGradeDefinition = {
  grade: 'k12',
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
    // k12 tree là twin của g12 → cùng editor flat (k12/g12 khác nhau ở dữ liệu
    // lớp 10–12 vs đề thi, không ở shape editor).
    contentEditor: 'flat',
    market: 'DOL',
    api: thptAuthoringApi('k12'),
  },
  marketer: { surface: 'seo-listing', dimensions: ['subject'] },
};
