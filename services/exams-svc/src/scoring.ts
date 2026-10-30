// scoring.ts — mock scorer. exams-svc là "the ONE authoritative scorer" (master plan
// §3.5) nhưng T3 là MOCK KHÔNG queue: chấm exact ngay khi timer scoringDelayMs hết
// (status → partial — record-audio chưa có điểm), phần AI (scorerKind ai-grading)
// thêm aiDelayMs nữa rồi mới scored. Ở flow thật 2 phase này là 2 event Kafka
// (grading.requested → exam.scored) — seam giữ nguyên, chỉ đổi timer → producer.
import type { MockForm, ServerQuestion } from './forms.data.js';
import { formQuestions } from './forms.data.js';

export interface AnswerEntry {
  questionUuid: string;
  /** per-semantic: string | string[] | {statementId,value}[] | {blankId,text}[] | {audioRef} */
  value: unknown;
}

export interface QuestionResult {
  questionUuid: string;
  semantic: ServerQuestion['semantic'];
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
      return { score: 0, correct: false };
  }
}

/**
 * Phase 1 (exact) — chấm mọi scorerKind != ai-grading. record-audio + câu không
 * có answer → score null (pending). Phase 2 (AI mock) do AttemptsRepo set điểm.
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
