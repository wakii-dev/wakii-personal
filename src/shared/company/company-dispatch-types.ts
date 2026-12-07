// BO-003 — DispatchIntent (plan §16.4): snapshot quyết định authorize cho mọi
// dispatch ticket TRƯỚC claim (cả 2 đường headless spawn + bot hand-off — đều
// qua cron loop spawn branch). Trace CEO request → bot thực thi: 1 intent per
// authorize decision, audit event ATOMIC cùng transaction (service
// company-dispatch-service.ts). Types song song company-bot-types.ts.
// Lệch plan §16.4 (captain duyệt): actorBotId/targetBotId `string | null` —
// đường headless cron không có bot identity (system actor), plan ghi string.

/** Vòng đời intent (plan §16.4 DispatchIntent.status). BO-003 chỉ dùng
 *  authorized/denied/claimed; proposed/running/completed/expired/failed là
 *  trạng thái kế hoạch cho phase sau (không build transition). */
export type DispatchIntentStatus =
  | 'proposed'
  | 'authorized'
  | 'claimed'
  | 'running'
  | 'completed'
  | 'denied'
  | 'expired'
  | 'failed'

/** Dependency snapshot tại thời điểm authorize (BO-002A DependencyResult —
 *  3 variant, không gộp "đọc hỏng" vào "không có blocker"). */
export type DependencySnapshot = {
  state: 'known' | 'unknown' | 'not_required'
  /** Identifier blocker còn active (local depends_on chưa done + Linear
   *  blockedBy inbound). */
  blockers: string[]
  checkedAt: number
}

/** Một quyết định authorize dispatch (map 1-1 cột migration v17). */
export type DispatchIntent = {
  intentId: string
  /** Bot yêu cầu dispatch — NULL khi cron headless (system actor, lệch plan
   *  §16.4 string — captain duyệt). */
  actorBotId: string | null
  /** Bot nhận nhiệm vụ — NULL khi đường headless spawn. */
  targetBotId: string | null
  /** BO-005+ context — NULL ở phase này. */
  projectId: string | null
  /** BO-005+ context — NULL ở phase này. */
  squadId: string | null
  /** String(ticket.id) — TEXT theo plan shape. */
  ticketId: string
  action: string
  /** JSON string — BO-001B resource scope wiring là package sau ('[]'). */
  resourceScope: string
  /** `${mode}@1` — mode resolve từ ORCA_DISPATCH_POLICY_MODE. */
  policyVersion: string
  /** JSON string DependencySnapshot. */
  dependencySnapshot: string
  approvalId: string | null
  status: DispatchIntentStatus
  createdAt: number
  updatedAt: number
}
