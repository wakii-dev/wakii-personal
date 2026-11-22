// examModel — state model thuần của exam runner (WEAVER port doltech exam UI).
// Nguồn hành vi: doltech libs/modules/src/lib/student-do-test (QuestionBar,
// AllSectionQuestionBar, BottomNavigation, ReadingTestSubmission) — phần store
// mobx của doltech được thay bằng pure functions + useState ở runner.
import type { ExamAnswer, ExamForm, ExamQuestion, ExamSemantic } from '../../exam-api';

// ── Section skill ────────────────────────────────────────────────────────────

/** Skill của section — doltech phân phối layout theo skill (Reading 2-pane,
 * Listening 1-cột) + label Passage/Section. Wakii contract FormSection chưa có
 * trường skill (S3a sẽ thêm) → suy từ id/title theo convention `sec-<skill>`. */
export type SectionSkill = 'reading' | 'listening' | 'speaking' | 'writing';

export function sectionSkillOf(section: { id: string; title: string }): SectionSkill {
  const key = `${section.id} ${section.title}`.toLowerCase();
  if (key.includes('listen')) return 'listening';
  if (key.includes('speak')) return 'speaking';
  if (key.includes('writ')) return 'writing';
  return 'reading';
}

/** Nhãn section theo skill — doltech TestProgress: Reading → "Passage",
 * Listening → "Section" (nói/ viết chưa có runner riêng ở doltech desktop). */
export const SECTION_LABEL: Record<SectionSkill, string> = {
  reading: 'Passage',
  listening: 'Section',
  speaking: 'Section',
  writing: 'Section',
};

// ── Đánh số câu ───────────────────────────────────────────────────────────────

/** Vị trí 1 câu trong form: (sectionIndex, questionIndex) + số chạy liên tục. */
export interface FlatQuestion {
  sectionIndex: number;
  questionIndex: number;
  question: ExamQuestion;
  /** Số câu chạy liên tục 1..N qua các section (IELTS answer-sheet style). */
  no: number;
}

/** Phẳng hoá form kèm offset đánh số — mirror ExamPage cũ `offsets` + palette
 * của doltech `bottomBarQuestionNoes`. */
export function flattenWithOffsets(form: ExamForm): FlatQuestion[] {
  const out: FlatQuestion[] = [];
  let no = 1;
  form.sections.forEach((section, sectionIndex) => {
    section.questions.forEach((question, questionIndex) => {
      out.push({ sectionIndex, questionIndex, question, no });
      no += 1;
    });
  });
  return out;
}

// ── Answer helpers ────────────────────────────────────────────────────────────

/** Answer entry có nội dung thật (không đếm mảng rỗng / chuỗi rỗng) — giữ nguyên
 * semantics của ExamPage cũ để answered-count + submit filter không đổi. */
export function hasAnswer(value: unknown): boolean {
  if (Array.isArray(value)) return value.length > 0;
  return value !== undefined && value !== null && value !== '';
}

/**
 * Adapter value RENDERER ↔ value CONTRACT submit.
 *
 * Renderer @wakii/fe-shared/question emit đúng shape `userAnswers` của schema
 * (vd single-choice → string[], text-blank → {blankId, userAnswer}[]), trong
 * khi submit contract exams.yaml chấm single-choice là string key và blank map
 * {blankId, text} (engine.ts scoreExact). Hai hàm này giữ POST payload GIỐNG
 * HỆT ExamPage cũ — contract không đổi khi đổi renderer.
 */
export function toContractValue(semantic: ExamSemantic, value: unknown): unknown {
  if (!hasAnswer(value)) return value;
  if (semantic === 'single-choice' && Array.isArray(value)) {
    const first = value[0];
    return typeof first === 'string' ? first : value;
  }
  if (semantic === 'text-blank' && Array.isArray(value)) {
    return (value as { blankId?: unknown; userAnswer?: unknown }[])
      .filter((a) => a && typeof a === 'object')
      .map((a) => ({ blankId: String(a.blankId), text: String(a.userAnswer ?? '') }));
  }
  return value;
}

/** Ngược toContractValue — khôi phục draft / resume thành value cho renderer. */
export function toRendererValue(semantic: ExamSemantic, value: unknown): unknown {
  if (value === undefined || value === null) return undefined;
  if (semantic === 'single-choice') {
    return typeof value === 'string' ? [value] : value;
  }
  if (semantic === 'text-blank' && Array.isArray(value)) {
    return (value as { blankId?: unknown; text?: unknown }[])
      .filter((a) => a && typeof a === 'object')
      .map((a) => ({ blankId: String(a.blankId), userAnswer: String(a.text ?? '') }));
  }
  return value;
}

// ── Palette state machine ─────────────────────────────────────────────────────

/** Trạng thái chip trong palette — doltech QuestionNumberButton isV2:
 * default (white/neutral40 border) · answered (blue10/blue100) · current
 * (outline neutral80 / blue100 khi answered). */
export type PaletteChipState = 'current' | 'answered' | 'unanswered';

/**
 * State machine chip: current > answered > unanswered (current vẫn giữ nền
 * answered nếu đã trả lời — doltech `selected` là OUTLINE thêm vào, không thay
 * nền type).
 */
export function paletteChipState(answered: boolean, current: boolean): PaletteChipState {
  if (current) return 'current';
  return answered ? 'answered' : 'unanswered';
}

// ── Submit gating ─────────────────────────────────────────────────────────────

/** Payload submit từ answers map — filter câu rỗng, convert value về contract
 * shape. Thứ tự theo số câu (đảm định, dễ assert). */
export function buildSubmitPayload(
  flat: FlatQuestion[],
  answers: Record<string, unknown>,
): ExamAnswer[] {
  return flat
    .filter(({ question }) => hasAnswer(answers[question.uuid]))
    .map(({ question }) => ({
      questionUuid: question.uuid,
      value: toContractValue(question.semantic, answers[question.uuid]),
    }));
}

/** Số câu đã trả lời theo answers map. */
export function countAnswered(flat: FlatQuestion[], answers: Record<string, unknown>): number {
  return flat.filter(({ question }) => hasAnswer(answers[question.uuid])).length;
}

// ── Section durations ─────────────────────────────────────────────────────────

/**
 * Thời lượng mỗi section (giây). Doltech có testSection.totalDuration riêng;
 * wakii contract chỉ có form.durationSec → chia đều (S3a thêm per-section
 * duration thì thay ở 1 chỗ này).
 */
export function sectionDurationsSec(form: ExamForm): number[] {
  const n = Math.max(form.sections.length, 1);
  return form.sections.map(() => Math.floor(form.durationSec / n));
}

/** Format MM:SSs — doltech ReadingTimeLimit (`<Timer.Minutes/>:<Timer.Seconds/>s`). */
export function formatTimer(seconds: number): string {
  const safe = Math.max(Math.floor(seconds), 0);
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}s`;
}
