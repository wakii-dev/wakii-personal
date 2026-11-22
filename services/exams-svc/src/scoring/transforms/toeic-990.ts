// toeic-990.ts — transform raw → TOEIC L&R scale (vertical `toeic`).
// Cấu trúc theo design §3.8.1: TOEIC LR = 200 Q (L 100 + R 100), mỗi skill
// scaled 5–495, total 10–990. Bảng conversion ETS thật là tài liệu độc quyền —
// KHÔNG có trong legacy repo (đã quét: chỉ còn UI score-display) → per-skill
// scale dùng LINEAR default (documented engineering default, golden test khóa
// hành vi + bounds; thay bằng bảng thật khi có oracle — cùng mục CHỜ-OWNER
// với ielts-band). CEFR inverse từ legacy IETLSScoreConverter (score-util.ts)
// cột `toeic` — xem cefrFromTotal().
import type { SectionScore } from '../engine.js';

export interface ToeicSectionScaled {
  correct: number;
  total: number;
  /** 5–495 (linear default) */
  scaled: number;
}

export interface ToeicScaled {
  transform: 'toeic-990';
  listening: ToeicSectionScaled;
  reading: ToeicSectionScaled;
  /** 10–990 */
  total: number;
  cefr: string;
}

export const TOEIC_SKILL_MIN = 5;
export const TOEIC_SKILL_MAX = 495;
export const TOEIC_TOTAL_MIN = 10;
export const TOEIC_TOTAL_MAX = 990;

/** Linear scale 5–495: 5 + round(frac × 490), clamp bounds. */
export function scaleTo495(correct: number, total: number): number {
  if (total <= 0) return TOEIC_SKILL_MIN;
  const frac = Math.min(1, Math.max(0, correct / total));
  const scaled = TOEIC_SKILL_MIN + Math.round(frac * (TOEIC_SKILL_MAX - TOEIC_SKILL_MIN));
  return Math.min(TOEIC_SKILL_MAX, Math.max(TOEIC_SKILL_MIN, scaled));
}

/** CEFR brackets theo cột `toeic` của legacy IETLSScoreConverter (ielts-band.ts
 *  port): 785-990 · 605-780 · 405-600 · 0-405. Bảng legacy map 1 range TOEIC →
 *  NHIỀU band (785-990 = band 8–9 = C1–C2) — inverse này lấy FIRST-match theo
 *  thứ tự bảng (band cao trước) = đỉnh của bracket, convention documented. */
const TOEIC_CEFR_BRACKETS: ReadonlyArray<{ from: number; to: number; cefr: string }> = [
  { from: 785, to: 990, cefr: 'C2' },
  { from: 605, to: 780, cefr: 'B2' },
  { from: 405, to: 600, cefr: 'B1' },
  { from: 0, to: 405, cefr: 'A1B1' }, // legacy bucket '<4' — giá trị verbatim
];

export function cefrFromTotal(total: number): string {
  const hit = TOEIC_CEFR_BRACKETS.find((b) => total >= b.from && total <= b.to);
  return hit?.cefr ?? 'A1B1';
}

function sectionScaled(sections: SectionScore[], skill: 'listening' | 'reading'): ToeicSectionScaled {
  const s = sections.find((x) => x.skill === skill);
  const correct = s?.correct ?? 0;
  const total = s?.total ?? 0;
  return { correct, total, scaled: scaleTo495(correct, total) };
}

/** Transform chính: section scores (engine) → TOEIC L&R 10–990.
 *  Skill thiếu (form không có section đó) → 0/0 → scaled = min (5). */
export function toToeic990(sections: SectionScore[]): ToeicScaled {
  const listening = sectionScaled(sections, 'listening');
  const reading = sectionScaled(sections, 'reading');
  const total = Math.min(TOEIC_TOTAL_MAX, Math.max(TOEIC_TOTAL_MIN, listening.scaled + reading.scaled));
  return { transform: 'toeic-990', listening, reading, total, cefr: cefrFromTotal(total) };
}
