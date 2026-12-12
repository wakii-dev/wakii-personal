// BO-015 — Performance + learning types (plan §3.2, §9, P5 exit line 614)
//
// Entity PerformanceRecord per §3.2 verbatim: botId, period, metric, value,
// evidenceRef — mở rộng BẮT BUỘC per §9: denominator + timeWindow + source.
// Metrics fence §9: xếp hạng bot theo RATE (value/denominator), CẤM raw count
// đơn lẻ. Learning entries gắn correlationId — traceability xuyên suốt
// Owner→CEO→Captain→Ticket→worker→PR→verify (P5 exit line 614).

/** Performance record (§3.2 + §9). */
export type PerformanceRecord = {
  performanceId: string
  botId: string
  period: string
  metric: string
  value: number
  denominator: number
  timeWindow: string
  source: string
  evidenceRef: string
  createdAt: number
}

/** Ghi nhận performance input. */
export type RecordPerformanceInput = {
  botId: string
  period: string
  metric: string
  value: number
  denominator: number
  timeWindow: string
  source: string
  evidenceRef: string
  actor: string
}

/** Filter listPerformance. */
export type PerformanceFilter = {
  botId?: string
  period?: string
  metric?: string
}

/** Kết quả rankBots — rate = value/denominator (§9, không raw count). */
export type RankedBot = {
  botId: string
  value: number
  denominator: number
  rate: number
  evidenceRef: string
}

/** Learning outcome 3 giá trị. */
export type LearningOutcome = 'success' | 'failure' | 'lesson'

/** Learning entry (P5 traceability line 614). */
export type LearningEntry = {
  learningId: string
  botId: string
  correlationId: string | null
  topic: string
  outcome: LearningOutcome
  summary: string
  evidenceRef: string
  createdAt: number
}

/** Ghi nhận learning input. */
export type RecordLearningInput = {
  botId: string
  topic: string
  outcome: LearningOutcome
  summary: string
  evidenceRef: string
  correlationId?: string | null
  actor: string
}
