// engine.ts — THE ONE authoritative scorer (master plan §3.5, risk R3:
// "declare ONE authoritative scorer (server-side)"). Chấm exact theo 10 answer
// semantics của question schema v1 (T1), rồi áp transform theo vertical
// (transforms/ielts-band.ts · transforms/toeic-990.ts). CLIENT KHÔNG BAO GIỜ
// chấm — scoring client-side legacy (dictation/junior) trở thành server
// transform (split-brain fix R3). Pure function, không IO — unit + golden-master
// test trực tiếp.
//
// Câu `ai-grading` (record-audio/writing) KHÔNG chấm ở đây — ở flow thật đi qua
// grading.requested → ai-grading-svc → grading.completed (grading-events.md);
// output engine giữ score null cho chúng → attempt status 'partial' đến khi
// merge AI lands (task riêng). Transform đánh dấu skill còn pending.
import type { MockForm, SemanticId, ServerQuestion } from '../forms.data.js';
import { formQuestions } from '../forms.data.js';
import { toIeltsBand, type IeltsScaled } from './transforms/ielts-band.js';
import { toToeic990, type ToeicScaled } from './transforms/toeic-990.js';

export interface AnswerEntry {
  questionUuid: string;
  /** per-semantic: string | string[] | {statementId,value}[] | {blankId,text}[] | {audioRef} */
  value: unknown;
}

export interface QuestionResult {
  questionUuid: string;
  semantic: SemanticId;
  scorerKind: string;
  /** null = chưa chấm xong (AI pending) */
  score: number | null;
  maxScore: number;
  correct: boolean | null;
}

export interface AttemptResult {
  rawScore: number;
  maxScore: number;
  aiPending: boolean;
  perQuestion: QuestionResult[];
}

/** Skill breakdown cho transform — correct/total theo section (sec-<skill>). */
export interface SectionScore {
  sectionId: string;
  skill: string;
  correct: number;
  total: number;
  /** section có câu ai-grading chưa settled → transform bỏ khỏi average */
  pending: boolean;
}

export type ScaledDocument = IeltsScaled | ToeicScaled | null;

const normalize = (s: string): string => s.trim().toLowerCase().replace(/\s+/g, ' ');

function scoreExact(q: ServerQuestion, value: unknown): { score: number; correct: boolean } {
  switch (q.semantic) {
    case 'single-choice': {
      const expected = q.correctOptions?.[0];
      return { score: value === expected ? 1 : 0, correct: value === expected };
    }
    case 'multi-choice': {
      const expected = [...(q.correctOptions ?? [])].sort();
      const got = Array.isArray(value) ? [...(value as unknown[]).map(String)].sort() : [];
      const ok = expected.length === got.length && expected.every((k, i) => k === got[i]);
      return { score: ok ? 1 : 0, correct: ok };
    }
    case 'three-way': {
      const expected = q.correctAnswers ?? [];
      const got = Array.isArray(value) ? (value as { statementId: string; value: string }[]) : [];
      const ok =
        expected.length === got.length &&
        expected.every((e) => got.some((g) => g.statementId === e.statementId && g.value === e.value));
      return { score: ok ? 1 : 0, correct: ok };
    }
    case 'text-blank': {
      const expected = q.blanks ?? [];
      const got = Array.isArray(value) ? (value as { blankId: string; text: string }[]) : [];
      const ok =
        expected.length === got.length &&
        expected.every((b) =>
          got.some((g) => g.blankId === b.id && normalize(String(g.text)) === normalize(b.correctAnswer)),
        );
      return { score: ok ? 1 : 0, correct: ok };
    }
    default:
      // select-per-statement / select-into-blank / drag-pair / ordered-list /
      // categorize: exact rules tiếp tục port theo golden-master S0.5 khi
      // vertical đó vào engine (task riêng) — hiện chỉ xuất hiện ở mock form
      // ielts (4 exact semantics) + record-audio (ai-grading).
      return { score: 0, correct: false };
  }
}

/**
 * Phase exact — chấm mọi question KHÔNG phải ai-grading theo answer key của
 * form. Câu ai-grading giữ score null (pending). Câu không có answer → 0 điểm
 * (đã nộp mà bỏ trống).
 */
export function scoreExactPhase(form: MockForm, answers: AnswerEntry[]): AttemptResult {
  const byUuid = new Map(answers.map((a) => [a.questionUuid, a.value]));
  const perQuestion: QuestionResult[] = formQuestions(form).map((q) => {
    if (q.scorerKind === 'ai-grading') {
      return { questionUuid: q.uuid, semantic: q.semantic, scorerKind: q.scorerKind, score: null, maxScore: 1, correct: null };
    }
    const value = byUuid.get(q.uuid);
    if (value === undefined) {
      return { questionUuid: q.uuid, semantic: q.semantic, scorerKind: q.scorerKind, score: 0, maxScore: 1, correct: false };
    }
    const { score, correct } = scoreExact(q, value);
    return { questionUuid: q.uuid, semantic: q.semantic, scorerKind: q.scorerKind, score, maxScore: 1, correct };
  });
  return {
    rawScore: perQuestion.reduce((sum, r) => sum + (r.score ?? 0), 0),
    maxScore: perQuestion.length,
    aiPending: perQuestion.some((r) => r.score === null),
    perQuestion,
  };
}

/** Section id convention `sec-<skill>` (forms.data) → skill cho transform. */
export function skillOfSection(sectionId: string): string {
  return sectionId.replace(/^sec-/, '');
}

/** Aggregate perQuestion theo section → input cho transform. */
export function sectionScores(form: MockForm, result: AttemptResult): SectionScore[] {
  const scores = new Map(result.perQuestion.map((r) => [r.questionUuid, r]));
  return form.sections.map((section) => {
    let correct = 0;
    let pending = false;
    for (const q of section.questions) {
      const r = scores.get(q.uuid);
      if (!r) continue;
      if (r.score === null) {
        pending = true;
        continue;
      }
      correct += r.score;
    }
    return { sectionId: section.id, skill: skillOfSection(section.id), correct, total: section.questions.length, pending };
  });
}

/**
 * Transform registry theo vertical (§3.6 — vertical là declaration, engine
 * không biết brand). Vertical lạ → scaled null (chỉ raw score — transform cho
 * vertical đó port sau theo đúng vòng golden-master).
 */
export function applyTransform(form: MockForm, result: AttemptResult): ScaledDocument {
  const sections = sectionScores(form, result);
  switch (form.vertical) {
    case 'ielts':
      return toIeltsBand(sections);
    case 'toeic':
      return toToeic990(sections);
    default:
      return null;
  }
}
