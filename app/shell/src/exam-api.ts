// API layer exam của shell — gọi exams-svc theo contract contracts/openapi/exams.yaml
// (T3 mock: forms/submit/status; T4 student flow tiêu thụ). Base URL build-time RIÊNG
// (conventions/06): dev native = http://localhost:3004 (exams-svc trực tiếp, CORS dev
// mở — conventions/07); prod = '' (same-origin qua gateway — pass-through giữ prefix
// /api/exams, nginx.conf T3 cutover). JWT + error envelope do fe-shared ApiClient
// (READ-ONLY) lo — mirror tasks/src/api.ts (timeoutFetch bind lazy cho vi.stubGlobal).
// S2-T4: token từ authTokenStorage (memory-only — access token của auth-client).
import { ApiClient, ApiError } from '@wakii/fe-shared';
import { authTokenStorage } from '@wakii/fe-shared/auth-client';
import { timeoutFetch } from './api';

const EXAMS_TIMEOUT_MS = 10_000;

export const examsApi = new ApiClient({
  baseUrl: __EXAMS_API_BASE_URL__,
  tokenStorage: authTokenStorage,
  fetchImpl: timeoutFetch(EXAMS_TIMEOUT_MS),
});

/** 10 answer-semantics canonical — question schema v1 (T1), discriminator của câu hỏi. */
export type ExamSemantic =
  | 'single-choice'
  | 'multi-choice'
  | 'three-way'
  | 'select-per-statement'
  | 'text-blank'
  | 'select-into-blank'
  | 'drag-pair'
  | 'ordered-list'
  | 'record-audio'
  | 'categorize';

/** Student view — trường server-only (correctOptions/…) đã bị strip ở API layer (§21.3). */
export interface ExamQuestion {
  uuid: string;
  /** Legacy enum value (mapKey family:key) — trace ngược, không dùng để render. */
  type: string;
  semantic: ExamSemantic;
  rendererId: string;
  scorerKind: string;
  options?: { key: string; content: unknown }[];
  /** three-way: 'true-false-not-given' | … (preset semantic con). */
  preset?: string;
  statements?: { id: string; text: string }[];
  /** text-blank: mảng paragraph, children xen kẽ text + {blank: id} định vị ô điền. */
  editorValue?: { type: string; children: { text?: string; blank?: string }[] }[];
  /** text-blank: id/no để định vị UI (correctAnswer server-only đã strip). */
  blanks?: { id: string; no: number }[];
  promptRef?: string;
  minDurationSec?: number;
  maxDurationSec?: number;
  [key: string]: unknown; // additionalProperties: true theo schema v1
}

export interface ExamFormSection {
  id: string;
  title: string;
  questions: ExamQuestion[];
}

export interface ExamForm {
  id: string;
  title: string;
  vertical: string;
  level: string;
  durationSec: number;
  questionCount: number;
  /** Mock affordance (T3) — attempt mở sẵn để nộp; attempt thật lands với S3a. */
  mockAttemptId: string;
  sections: ExamFormSection[];
}

export type AttemptStatus = 'open' | 'pending' | 'partial' | 'scored';

export interface QuestionResult {
  questionUuid: string;
  semantic: string;
  scorerKind: string;
  /** null = chưa settle (AI pending). */
  score: number | null;
  maxScore: number;
  correct: boolean | null;
}

/** FE mirror ielts-band transform document (services/exams-svc scoring/transforms/ielts-band.ts). */
export interface IeltsSkillBand {
  skill: string;
  /** null = skill còn câu AI pending — chưa chấm xong. */
  band: number | null;
  correct: number;
  total: number;
  pending: boolean;
}

export interface IeltsBandScaled {
  transform: 'ielts-band';
  skills: IeltsSkillBand[];
  /** Band tổng — null khi CHƯA skill nào settled. */
  overall: number | null;
  cefr: string | null;
  range: { headline: string; description: string } | null;
}

/**
 * Vertical transform output (exams.yaml AttemptResult.scaled) — opaque ngoài
 * `transform`; consumer narrow qua type-guard isIeltsBandScaled().
 */
export type ScaledDocument = ({ transform: string } & Record<string, unknown>) | null;

/** Type-guard scaled → ielts-band document (vertical khác → false). */
export function isIeltsBandScaled(scaled: unknown): scaled is IeltsBandScaled {
  return (
    typeof scaled === 'object' &&
    scaled !== null &&
    (scaled as { transform?: unknown }).transform === 'ielts-band'
  );
}

export interface AttemptResult {
  rawScore: number;
  maxScore: number;
  aiPending: boolean;
  /** Có mặt sau khi chấm (exam.scored) — shape theo vertical transform. */
  scaled?: ScaledDocument;
  perQuestion: QuestionResult[];
}

/** Attempt view — submit handle + status poll (durable-accept §3.5: 202 KHÔNG mang score). */
export interface ExamAttempt {
  attemptId: string;
  formId: string;
  userId: string;
  status: AttemptStatus;
  submissionId: string | null;
  submittedAt: string | null;
  scoredAt: string | null;
  result: AttemptResult | null;
}

/** Per-semantic value shapes (schema v1) — key option | mảng key | map phát biểu | map ô điền. */
export type ExamAnswerValue = string | string[] | { statementId: string; value: string }[] | { blankId: string; text: string }[];

export interface ExamAnswer {
  questionUuid: string;
  value: unknown;
}

export function fetchForm(formId: string): Promise<ExamForm> {
  return examsApi.get<ExamForm>(`/api/exams/v1/forms/${encodeURIComponent(formId)}`);
}

export function fetchAttempt(attemptId: string): Promise<ExamAttempt> {
  return examsApi.get<ExamAttempt>(`/api/exams/v1/attempts/${encodeURIComponent(attemptId)}`);
}

/** Durable-accept — 202 + handle; kết quả đọc qua fetchAttempt (poll). */
export function submitAttempt(attemptId: string, idempotencyKey: string, answers: ExamAnswer[]): Promise<ExamAttempt> {
  return examsApi.post<ExamAttempt>(`/api/exams/v1/attempts/${encodeURIComponent(attemptId)}/submit`, {
    idempotencyKey,
    answers,
  });
}

/** Câu hỏi phẳng theo thứ tự section — đánh số + join kết quả per-question. */
export function flattenQuestions(form: ExamForm): ExamQuestion[] {
  return form.sections.flatMap((s) => s.questions);
}

export { ApiError };
