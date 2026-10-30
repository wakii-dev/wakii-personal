// ielts-band.ts — transform raw → IELTS band (vertical `ielts`).
// PORT từ legacy evidence: doltech `libs/utils/src/lib/score-util.ts`
// (characterization anchor — golden-master test khóa từng vector):
//   * roundIeltsOverall  ← calculatorIELTSScore: avg 4 skill (toFixed(2)) +
//     quy tắc làm tròn [.25→.5, .75→lên] — VERBATIM kể cả boundary quirk .99
//     (parity rule: legacy cho x.99 → làm tròn XUỐNG; xem test golden).
//   * IELTS_SCORE_CONVERTER ← IETLSScoreConverter (band → TOEIC/TOEFL/CEFR/PtE).
//   * getIeltsRange ← getIELTSRange + IETLSScoreRange (band → headline/description).
// Phần ENGINEERING DEFAULT (chưa có oracle legacy — CHỜ-OWNER: legacy BE source,
// Open Q12): band từng skill từ raw fraction (linear .5-step) — khi golden
// master server-score legacy có, thay bằng bảng quy đổi thật.
import type { SectionScore } from '../engine.js';

export interface IeltsSkillBand {
  skill: string;
  /** null = skill còn câu AI pending — chưa chấm xong */
  band: number | null;
  correct: number;
  total: number;
  pending: boolean;
}

export interface IeltsScaled {
  transform: 'ielts-band';
  skills: IeltsSkillBand[];
  /** band tổng — null khi CHƯA skill nào settled */
  overall: number | null;
  cefr: string | null;
  range: { headline: string; description: string } | null;
}

/** Quy tắc làm tròn band legacy — VERBATIM score-util.ts calculatorIELTSScore.
 *  decimal sau toFixed(2): [0.01,0.25)→0 · [0.25,0.75)→0.5 · [0.75,0.99]→1.
 *  Quirk giữ nguyên: decimal 0.99 (vd avg 6.99) rơi NGoài cả 3 nhánh (lodash
 *  inRange end-exclusive) → làm tròn XUỐNG — parity với legacy cho đến khi
 *  oracle legacy BE nói điều khác. */
export function roundIeltsOverall(avg: number): number {
  const arrScore = Number(avg.toFixed(2));
  const decimal = arrScore - Math.floor(arrScore);
  let roundDecimal = 0;
  if (decimal >= 0.01 && decimal < 0.25) {
    roundDecimal = 0;
  } else if (decimal >= 0.25 && decimal < 0.75) {
    roundDecimal = 0.5;
  } else if (decimal >= 0.75 && decimal < 0.99) {
    roundDecimal = 1;
  }
  return Math.floor(arrScore) + roundDecimal;
}

/** Tính band tổng từ band các skill ĐÃ settled — trung bình rồi round theo
 *  legacy rule. Divisor = số skill có điểm (legacy chia cố định 4 cho đủ 4
 *  skill; ở đây input có thể thiếu skill — mock/partial form — nên chia theo
 *  số skill settled; đủ 4 skill → KẾT QUẢ TRÙNG legacy calculatorIELTSScore). */
export function overallFromSkillBands(bands: number[]): number {
  if (bands.length === 0) return 0;
  return roundIeltsOverall(bands.reduce((acc, v) => acc + v, 0) / bands.length);
}

/** Engineering default: raw fraction → band (.5-step, linear, clamp [1,9]). */
export function bandFromFraction(correct: number, total: number): number {
  if (total <= 0) return 1;
  const frac = Math.min(1, Math.max(0, correct / total));
  const halfSteps = Math.round(frac * 18); // 9 band × 2 nửa band
  return Math.min(9, Math.max(1, halfSteps / 2));
}

/** IETLSScoreConverter port — band ('ielts') → range TOEIC/TOEFL/CEFR/PtE.
 *  Key legacy ' 4.5' trim thành '4.5' (data bug không đổi semantics). */
export const IELTS_SCORE_CONVERTER: ReadonlyArray<{
  ielts: string;
  toeic: string;
  toefl: string;
  cefr: string;
  pte: string;
}> = [
  { ielts: '9', toeic: '785-990', toefl: '118-120', cefr: 'C2', pte: '86' },
  { ielts: '8.5', toeic: '785-990', toefl: '115-117', cefr: 'C2', pte: '83' },
  { ielts: '8', toeic: '785-990', toefl: '110-114', cefr: 'C1', pte: '79' },
  { ielts: '7.5', toeic: '785-990', toefl: '102-109', cefr: 'C1', pte: '73' },
  { ielts: '7', toeic: '785-990', toefl: '94-101', cefr: 'C1', pte: '65' },
  { ielts: '6.5', toeic: '605-780', toefl: '79-93', cefr: 'B2', pte: '58' },
  { ielts: '6', toeic: '605-780', toefl: '60-78', cefr: 'B2', pte: '50' },
  { ielts: '5.5', toeic: '605-780', toefl: '46-59', cefr: 'B2', pte: '42' },
  { ielts: '5', toeic: '405-600', toefl: '35-45', cefr: 'B1', pte: '36' },
  { ielts: '4.5', toeic: '405-600', toefl: '32-34', cefr: 'B1', pte: '30' },
  // legacy bucket '<4' — mọi band < 4.5 không khớp key trên rơi vào đây
  { ielts: '<4', toeic: '0-405', toefl: '0-31', cefr: 'A1B1', pte: '0-30' },
];

/** IETLSScoreRange port (bỏ color — BE không render): band → headline/description. */
export const IELTS_SCORE_RANGE: ReadonlyArray<{ min: number; max: number; headline: string; description: string }> = [
  { min: 9, max: 9.6, headline: '😎 Thông thạo', description: 'Đã hoàn toàn nắm vững ngôn ngữ với một sự phù hợp, chính xác, lưu loát và thông hiểu hoàn toàn đầy đủ.' },
  { min: 8, max: 8.6, headline: '😍 Rất tốt', description: 'Hoàn toàn nắm vững ngôn ngữ chỉ đôi khi mắc lỗi như không chính xác, không phù hợp nhưng lỗi này chưa thành hệ thống. Trong những tình huống không quen thuộc có thể sẽ không hiểu. Sử dụng tốt với các chủ đề tranh luận tinh vi, phức tạp.' },
  { min: 7, max: 7.6, headline: '😁 Tốt', description: 'Nắm vững ngôn ngữ, nhưng đôi khi có những sự không chính xác, không phù hợp, không hiểu trong một số tình huống. Nói chung là sử dụng tốt ngôn ngữ phức tạp và hiểu những lí lẽ tinh vi.' },
  { min: 6, max: 6.6, headline: '😗️ Khá', description: 'Sử dụng ngôn ngữ tương đối hiệu quả tuy có những chỗ không chính xác, chỗ không phù hợp, không hiểu. Có thể sử dụng và hiểu tốt ngôn ngữ phức tạp , đặc biệt là trong những tình huống phức tạp.' },
  { min: 5, max: 5.6, headline: '😌 Bình thường', description: 'Sử dụng được một phần ngôn ngữ, nắm được nghĩa tổng quát trong phần lớn các tình huống, dù thường xuyên mắc lỗi. Có thể sử dụng ngôn ngữ trong các lĩnh vực riêng quen thuộc của mình.' },
  { min: 4, max: 4.6, headline: '😚 Hạn chế', description: 'Có sự thành thạo cơ bản bị hạn chế trong những tình huống quen thuộc. Thường có khó khăn trong việc sử dụng ngôn ngữ phức tạp.' },
  { min: 3, max: 3.6, headline: '😩 Cực kì hạn chế', description: 'Có thể nói và hiểu trong những tình huống rất quen thuộc. Thường thất bại trong giao tiếp.' },
  { min: 2, max: 2.6, headline: '😢 Kém', description: 'Không có những giao tiếp thực sự ngoại trừ những thông tin cơ bản nhất với những từ ngữ riêng lẻ / những cú pháp ngắn trong tình huống thông thường để đạt được mục đích tức thời. Khó khăn lớn trong việc nói, viết tiếng Anh.' },
  { min: 1, max: 1.6, headline: '😭 Không biết sử dụng', description: 'Hoàn toàn không có khả năng sử dụng tiếng Anh ngoài vài từ riêng lẻ.' },
  { min: 0, max: 1, headline: '😡 Bỏ thi', description: 'Không một thông tin nào để chấm bài. Người dự thi đã không thể tham dự kì thi.' },
];

/** getIELTSRange port — band → range entry (inRange: [min, max)). */
export function getIeltsRange(score: number): { headline: string; description: string } | null {
  const hit = IELTS_SCORE_RANGE.find((item) => score >= item.min && score < item.max);
  return hit ? { headline: hit.headline, description: hit.description } : null;
}

/** Converter lookup — band (x.0/x.5) → entry; band < 4.5 không khớp key → '<4'. */
export function getIeltsConverter(band: number): (typeof IELTS_SCORE_CONVERTER)[number] {
  const exact = IELTS_SCORE_CONVERTER.find(
    (e) => e.ielts !== '<4' && Number(e.ielts) === band,
  );
  return exact ?? IELTS_SCORE_CONVERTER[IELTS_SCORE_CONVERTER.length - 1];
}

const IELTS_SKILLS = ['listening', 'reading', 'writing', 'speaking'] as const;

/** Transform chính: section scores (engine) → band từng skill + band tổng. */
export function toIeltsBand(sections: SectionScore[]): IeltsScaled {
  const skillMap = new Map(sections.map((s) => [s.skill, s]));
  const skills: IeltsSkillBand[] = IELTS_SKILLS.filter((k) => skillMap.has(k)).map((skill) => {
    const s = skillMap.get(skill)!;
    if (s.pending) {
      return { skill, band: null, correct: s.correct, total: s.total, pending: true };
    }
    return { skill, band: bandFromFraction(s.correct, s.total), correct: s.correct, total: s.total, pending: false };
  });

  const settledBands = skills.filter((s) => s.band !== null).map((s) => s.band as number);
  const overall = settledBands.length > 0 ? overallFromSkillBands(settledBands) : null;
  return {
    transform: 'ielts-band',
    skills,
    overall,
    cefr: overall !== null ? getIeltsConverter(overall).cefr : null,
    range: overall !== null ? getIeltsRange(overall) : null,
  };
}
