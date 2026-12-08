// BO-013 — Workforce allocator types (plan §8.1, §16.2, §16.3). Eligibility
// là boolean MANDATORY trước (7 điều §8.1) — scoring KHÔNG BAO GIỜ override
// eligibility fail (§16.2). 7 factor luôn có cho MỌI candidate (kể cả
// ineligible — explainable), ineligible candidate score 0.

/** 7 factor scoring (plan §8.1) — cố định, KHÔNG mở rộng tự ý. */
export type AllocatorFactorId =
  | 'skill_fit'
  | 'capability_permission'
  | 'availability'
  | 'workload'
  | 'project_context'
  | 'conflict_of_interest'
  | 'reliability'

/** Điểm + lý do từng factor — reason bắt buộc (explainable §16.3). */
export type AllocatorFactor = {
  factorId: AllocatorFactorId
  score: number
  reason: string
}

/** 1 bot trong pool allocation: eligibility đã chốt + điểm + 7 factor. */
export type AllocatorCandidate = {
  botId: string
  eligible: boolean
  score: number
  factors: AllocatorFactor[]
  ineligibleReasons: string[]
}

/** Yêu cầu allocation từ dispatcher (Captain/dispatch). projectId +
 *  independentOfBotId là bối cảnh cho policy engine + conflict check
 * (ADR-011 §22.4: bot không tự verify deliverable của chính mình). */
export type AllocationRequest = {
  action: string
  actor: string
  requiredSkills: string[]
  preferredSkills?: string[]
  projectId?: string | null
  independentOfBotId?: string | null
  /** null/undefined → DEFAULT_BOT_CONCURRENCY_LIMIT (per request override). */
  concurrencyLimit?: number | null
}

/** Kết quả evaluateAllocation — ranking đầy đủ + bot được chọn (null khi
 *  không ai eligible — fail-closed §16.2, KHÔNG rơi về bot bị cấm). */
export type AllocationResult = {
  allocationId: string
  candidates: AllocatorCandidate[]
  selectedBotId: string | null
  generatedAt: number
}

/** Plan §8.1 "concurrency limit" chưa chốt số cụ thể — default repo-level,
 *  override được per request (AllocationRequest.concurrencyLimit). */
export const DEFAULT_BOT_CONCURRENCY_LIMIT = 3
