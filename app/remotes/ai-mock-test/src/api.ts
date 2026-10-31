// API layer remote `ai-mock-test` — gọi /api/ai-grading-svc (mirror app/remotes/activity/src/api.ts).
// 3 surface S1 (services/ai-grading-svc/src/routes/grading.ts):
//   POST /ai/v1/speech-token        — token ghi âm ngắn hạn (fake mode dev, §3.3)
//   POST /ai/v1/grading/jobs        — nộp bài → 202 + jobId (chấm ASYNC, §3.5)
//   GET  /ai/v1/grading/jobs/:id    — poll trạng thái job (queued → done|failed)
// Base URL build-time (conventions/06): dev native = '' qua dev-server proxy (rspack.config.mjs
// trỏ ai-grading-svc :3002); prod = '' same-origin qua gateway :8080 (pass-through giữ prefix).
// JWT + error envelope do fe-shared ApiClient (READ-LOCKED) lo.
// S2-T4: token từ authTokenStorage (memory-only, chia sẻ qua globalThis giữa shell/remote —
// xem app/shared/auth-client/README.md). Fallback ĐỌC legacy bp.jwt khi memory rỗng.
import { ApiClient, ApiError } from '@wakii/fe-shared';
import { authTokenStorage } from '@wakii/fe-shared/auth-client';

const TIMEOUT_MS = 10_000;

/** Wrap fetch với AbortController timeout — không timeout = UI treo vô hạn khi service chết
 * (mirror activity — fetchImpl bind LAZY tại call-time để vi.stubGlobal có hiệu lực). */
export function timeoutFetch(timeoutMs: number, fetchImpl?: typeof fetch): typeof fetch {
  return (input, init = {}) => {
    const doFetch = fetchImpl ?? fetch.bind(globalThis);
    if (init.signal) {
      // caller tự quản signal — không override
      return doFetch(input, init);
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(new Error(`timeout ${timeoutMs}ms`)), timeoutMs);
    return doFetch(input, { ...init, signal: controller.signal }).finally(() => clearTimeout(timer));
  };
}

export const api = new ApiClient({
  baseUrl: __API_BASE_URL__,
  tokenStorage: authTokenStorage,
  fetchImpl: timeoutFetch(TIMEOUT_MS),
});

/** Mirror response POST /ai/v1/speech-token — fake mode trả token dev, không đụng Azure thật. */
export interface SpeechToken {
  mode: string;
  token: string;
  /** TTL giây (service pin 600s). */
  expiresIn: number;
  note?: string;
}

/** Mirror GradingKind — services/ai-grading-svc/src/grading/provider.ts. */
export type GradingKind = 'speaking' | 'writing' | 'reasoning';

/** Mirror JobRecord — routes/grading.ts (GET /ai/v1/grading/jobs/:id). */
export interface GradingJob {
  id: string;
  attemptId: string;
  kind: GradingKind;
  status: 'queued' | 'done' | 'failed';
  result?: GradingJobResult;
  error?: string;
  provider?: string;
  createdAt: string;
}

/** Gợi ý cải thiện bài writing (HOI-14 — mirror improvement step của WritingImprovementCard). */
export interface ImprovementStepInput {
  title: string;
  description: string;
  content: string;
}

/** Từ vựng nên học (HOI-14 — mirror vocab item của VocabWordCard). */
export interface VocabItemInput {
  enWord: string;
  /** Phiên âm IPA. */
  transcription?: string;
  /** Nghĩa tiếng Việt (doltech viWords). */
  viWords?: string[];
  /** Câu ví dụ (expand card). */
  example?: string;
}

/**
 * HOI-14 (additive): result enriched cho full-runner UI — band IELTS theo tiêu chí
 * (criteria, thang 0–9 nửa đơn vị), nhận xét từng tiêu chí (comments), bài tham khảo
 * (answerSuggestion), improvement steps + vocab list. Provider fake S1 chỉ trả
 * score/subscores (thô 0–100) — FE map fallback (xem user-result/marked-result.ts);
 * các trường enriched này là contract provider S2, fixture tests dùng đầy đủ.
 */
export interface GradingJobResult {
  score: number;
  subscores: Record<string, number>;
  /** IELTS criteria name (TA/CC/LR/GRA · FC/LR/GRA/P) → band 0–9. */
  criteria?: Record<string, number>;
  /** IELTS criteria name → nhận xét của AI. */
  comments?: Record<string, string>;
  answerSuggestion?: string;
  improvementSteps?: ImprovementStepInput[];
  vocabList?: VocabItemInput[];
}

/** Body POST /ai/v1/grading/jobs — attemptId/kind/prompt bắt buộc (400 nếu thiếu). */
export interface SubmitJobInput {
  attemptId: string;
  kind: GradingKind;
  prompt: string;
  /** media-svc object key (S1 chưa có media-svc — FE gửi key quy ước, fake provider chỉ hash). */
  audioRef?: string;
  text?: string;
}

/** 202 response — accepted + handle (§3.5: KHÔNG bao giờ trả score trong response nộp). */
export interface EnqueueResponse {
  jobId: string;
  status: string;
  provider: string;
}

export function fetchSpeechToken(): Promise<SpeechToken> {
  return api.post<SpeechToken>('/api/ai-grading-svc/ai/v1/speech-token', {});
}

export function submitGradingJob(input: SubmitJobInput): Promise<EnqueueResponse> {
  return api.post<EnqueueResponse>('/api/ai-grading-svc/ai/v1/grading/jobs', input);
}

export function fetchGradingJob(id: string): Promise<GradingJob> {
  return api.get<GradingJob>(`/api/ai-grading-svc/ai/v1/grading/jobs/${encodeURIComponent(id)}`);
}

export { ApiError };
