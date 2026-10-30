import { thptAuthoringApi, type ThptGradeDefinition } from '../definition';

/**
 * hsa — đánh giá năng lực (purpose: `aptitude`), tổ chức PER-UNIVERSITY
 * (plan §17: "hsa=aptitude per-university"; Step 3: marketer configs
 * per-university → MỘT SEO surface parameterized).
 *
 * Bằng chứng:
 * - HSASectionTypeEnum nhóm theo 3 trường (legacy `//HN //HCM //Bach khoa HN`):
 *   ĐHQG HN (Toán-học-và-xử-lí-số-liệu · Văn-học-Ngôn-ngữ · Khoa-học ·
 *   Tiếng-Anh), ĐHQG HCM (Ngôn-ngữ · Toán-tư-duy-logic-phân-tích-số-liệu ·
 *   Toán-học · Giải-quyết-vấn-đề · Tư-duy-khoa-học), Bách khoa HN
 *   (Tư-duy-Toán-học · Tư-duy-Đọc-hiểu · Tư-duy-Khoa-học/Giải-quyết-vấn-đề).
 *   → dimension `universities` (đối xứng `provinces` của k10); section tables
 *   per-university đổ vào `scoring.rules` khi port transform `quy-doi`.
 * - `subjects` = 9 topic bank từ HSATopicTypeEnum/HSATopicTypeContent — content
 *   data-entry tổ chức theo topic dùng chung cả 3 trường.
 * - data-entry legacy: `full-test` + `practices-test` (theo loại đề, có
 *   section per university) → `contentEditor: 'section'`.
 * - Legacy math bank hsa (MathQuestionTypeEnum — 9 keys trong S0.5 inventory,
 *   gồm TRUE_FALSE_STATEMENTS → three-way) khác TRUE/FALSE-with-reasoning MỚI
 *   (S3b T2 — confirmed non-existent trong legacy).
 * - Scoring: `quy-doi` — điểm section quy đổi theo thang từng trường (§230
 *   "quy đổi"; §17: aptitude per-university).
 */
export const hsaDefinition: ThptGradeDefinition = {
  grade: 'hsa',
  purposes: ['aptitude'],
  subjects: [
    { key: 'english', name: 'Tiếng Anh' },
    { key: 'vietnamese', name: 'Tiếng Việt' },
    { key: 'physics', name: 'Vật lý' },
    { key: 'chemistry', name: 'Hóa học' },
    { key: 'biology', name: 'Sinh học' },
    { key: 'history', name: 'Lịch sử' },
    { key: 'geography', name: 'Địa lý' },
    { key: 'logic-data-analysis', name: 'Logic, phân tích số liệu' },
    { key: 'scientific-reasoning', name: 'Suy luận khoa học' },
  ],
  universities: ['dhqg-hn', 'dhqg-hcm', 'dh-bach-khoa-hn'],
  scoring: {
    transform: 'quy-doi',
    // rules: per-university section tables (HSASectionTypeEnum × 3 trường) —
    // đổ khi port transform `quy-doi` theo vòng golden-master (S3b T3 mở rộng
    // characterization hsa TRƯỚC — Appendix A).
    rules: {},
  },
  wizard: {
    steps: ['basicInfo', 'excelImport', 'content', 'preview', 'publishFor'],
    contentEditor: 'section',
    market: 'DOL',
    api: thptAuthoringApi('hsa'),
    // excelImport: cấu hình import hsa xác nhận khi characterization hsa mở
    // rộng (S3b T3) — giữ step đầy đủ theo wizard contract chung.
  },
  // Step 3: per-university marketer configs → MỘT surface parameterized;
  // legacy marketer/{full-test,practice-test} + SEO per trường (design §667).
  marketer: { surface: 'seo-listing', dimensions: ['testType', 'university'] },
};
