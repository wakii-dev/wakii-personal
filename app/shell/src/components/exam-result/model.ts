// exam-result/model.ts — logic thuần của màn kết quả thi (port student-test-result).
// Nguồn spec: doltech libs/modules/src/lib/student-test-result/
//   * QuestionPalletes.tsx            — markedStatus WRONG/CORRECT/MISSING → chip state
//   * components/ResultScore.tsx      — score/9 → percent vòng tròn (toFixed(1))
//   * footer/practice/components/*    — "Làm đúng X/Y" + điều hướng câu
// Wakii data: attempt.result (perQuestion + scaled ielts-band — exam-api.ts).
// Client KHÔNG chấm lại (R3) — mọi mapping dưới đây chỉ là PRESENTATION của
// raw data server trả.

import type { AnyQuestion } from '@wakii/fe-shared/question';
import { SEMANTIC_IDS, isQuestionValid, parseQuestion } from '@wakii/fe-shared/question';
import type { AttemptResult, ExamQuestion, IeltsSkillBand, QuestionResult } from '../../exam-api';
import { isIeltsBandScaled } from '../../exam-api';
import type { PaletteGroup } from './ResultPalette';

// ── Palette state ────────────────────────────────────────────────────────────

/**
 * Trạng thái chip câu hỏi — mirror markedStatus doltech (questionStatusMapper):
 * WRONG→wrong · CORRECT→correct · MISSING→missed (đây đặt tên `skipped`).
 * `pending` = câu AI chưa chấm xong (score null) — wakii-specific.
 */
export type PaletteStatus = 'correct' | 'wrong' | 'skipped' | 'pending';

/**
 * wakii perQuestion → palette state. correct===true → correct; score===null →
 * pending (AI); còn lại → wrong.
 *
 * `skipped` (MISSING doltech = bỏ trống) hiện KHÔNG phân biệt được từ
 * perQuestion — contract chưa trả cờ answered (câu bỏ trống và câu trả lời sai
 * đều `correct:false, score:0`). Component hỗ trợ sẵn state; bật khi API thêm
 * cờ (TODO note trong report).
 */
export function paletteStatusOf(r: QuestionResult): PaletteStatus {
  if (r.correct === true) return 'correct';
  if (r.score === null || r.correct === null) return 'pending';
  return 'wrong';
}

// ── Band 0–9 ─────────────────────────────────────────────────────────────────

/**
 * Fallback band từ raw fraction khi chưa có scaled transform — mirror
 * engineering default của svc (bandFromFraction: .5-step, linear, clamp [1,9]).
 * Ưu tiên `scaled.overall` (server là scorer duy nhất) — xem bandFromResult.
 */
export function bandFromRaw(correct: number, total: number): number {
  if (total <= 0) return 1;
  const frac = Math.min(1, Math.max(0, correct / total));
  const halfSteps = Math.round(frac * 18); // 9 band × 2 nửa band
  return Math.min(9, Math.max(1, halfSteps / 2));
}

/**
 * Band tổng 0–9 cho vòng điểm — nguồn THỨ TỰ ưu tiên:
 * 1. `result.scaled` ielts-band `overall` (authoritative — server transform);
 * 2. fallback `bandFromRaw(rawScore, maxScore)` (vertical chưa có transform /
 *    scaled null). null khi không có result.
 */
export function bandFromResult(result: AttemptResult | null): number | null {
  if (!result) return null;
  const scaled = result.scaled ?? null;
  if (isIeltsBandScaled(scaled) && typeof scaled.overall === 'number') {
    return scaled.overall;
  }
  return bandFromRaw(result.rawScore, result.maxScore);
}

/** Hiển thị band — doltech ResultScore: `score.toFixed(1)` (vd 6.5 → "6.5"). */
export function formatBand(band: number | null): string {
  return band === null ? '—' : band.toFixed(1);
}

// ── Section/skill aggregation ────────────────────────────────────────────────

/** Section id convention `sec-<skill>` (forms.data) → skill cho transform. */
export function skillOfSection(sectionId: string): string {
  return sectionId.replace(/^sec-/, '');
}

export interface SkillSummary {
  skill: string;
  correct: number;
  total: number;
  /** Section có câu ai-grading chưa settled. */
  pending: boolean;
  /** Band skill — từ scaled (nếu có), else fallback raw fraction. */
  band: number | null;
}

/**
 * Tổng hợp perQuestion theo section — mirror svc sectionScores + gắn band skill
 * (scaled.skills khi có, else bandFromRaw của section).
 */
export function skillSummaries(
  sections: { id: string; questions: ExamQuestion[] }[],
  result: AttemptResult,
): SkillSummary[] {
  const byUuid = new Map(result.perQuestion.map((r) => [r.questionUuid, r]));
  const raw = result.scaled ?? null;
  const scaledSkills = isIeltsBandScaled(raw)
    ? new Map<string, IeltsSkillBand>(raw.skills.map((s) => [s.skill, s]))
    : new Map<string, IeltsSkillBand>();
  return sections.map((section) => {
    let correct = 0;
    let pending = false;
    for (const q of section.questions) {
      const r = byUuid.get(q.uuid);
      if (!r) continue;
      if (r.score === null) {
        pending = true;
        continue;
      }
      correct += r.score;
    }
    const skill = skillOfSection(section.id);
    const scaled = scaledSkills.get(skill);
    return {
      skill,
      correct,
      total: section.questions.length,
      pending,
      band: scaled ? scaled.band : pending ? null : bandFromRaw(correct, section.questions.length),
    };
  });
}

/** Header nhóm palette theo section — doltech QuestionPalletes: Section/Passage. */
export function sectionHeaderOf(sectionId: string, index: number): string {
  return `${skillOfSection(sectionId) === 'listening' ? 'Section' : 'Passage'} ${index + 1}`;
}

/** Nhóm palette sidebar — cấu trúc QuestionPalletes (header + chip theo section). */
export function buildPaletteGroups(
  sections: { id: string; questions: ExamQuestion[] }[],
  perQuestion: QuestionResult[],
): PaletteGroup[] {
  const byUuid = new Map(perQuestion.map((r) => [r.questionUuid, r]));
  let no = 0;
  return sections.map((section, i) => ({
    title: sectionHeaderOf(section.id, i),
    items: section.questions.map((q) => {
      no += 1;
      const r = byUuid.get(q.uuid);
      // Không có perQuestion (thiếu data) → chip wrong mờ theo fallback footer
      return { no, status: r ? paletteStatusOf(r) : 'wrong' };
    }),
  }));
}

// ── Question adapter (fe-shared renderer) ────────────────────────────────────

/**
 * ExamQuestion (student view) → AnyQuestion cho @wakii/fe-shared/question
 * renderers. Student payload đã strip server-only fields (correctOptions,
 * blanks[].correctAnswer — schema v1 §21.3) nên `parseQuestion` đầy đủ KHÔNG
 * parse được → normalize runtime shape (renderer chỉ đọc display fields:
 * options/statements/blanks[id,no]/editorValue/preset) rồi cast có kiểm soát.
 */
export function toRenderedQuestion(q: ExamQuestion): AnyQuestion | null {
  if (isQuestionValid(q)) return parseQuestion(q);
  const normalized = {
    ...q,
    marked: Array.isArray(q.marked) ? q.marked : [],
    markedForReview: Boolean(q.markedForReview),
    options: q.options ?? [],
    statements: q.statements ?? [],
    blanks: (q.blanks ?? []).map((b) => ({ correctAnswer: '', ...b })),
  };
  // Payload thiếu display fields bắt buộc (vd semantic lạ chưa có renderer) →
  // null, list render fallback card thay vì crash cả trang (registry loud-fail
  // giữ ở tầng fe-shared cho dev; đây là ranh giới dữ liệu runtime).
  if (typeof q.semantic !== 'string' || !(SEMANTIC_IDS as readonly string[]).includes(q.semantic)) {
    return null;
  }
  return normalized as unknown as AnyQuestion;
}
