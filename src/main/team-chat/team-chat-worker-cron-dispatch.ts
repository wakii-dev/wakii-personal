// BO-003 — tách từ team-chat-worker-cron.ts (max-lines 320 ratchet): policy
// mode resolve + authorize seam builder. Logic giữ nguyên, move only.
import { createDependencyReader } from './lib/dependency-contract.mjs'
import { decideDispatch } from './lib/dependency-policy.mjs'
import {
  createAuthorizedDispatchIntent,
  createDeniedDispatchIntent
} from './company-dispatch-service'
import type { DependencySnapshot } from '../../shared/company/company-dispatch-types'
import { botSeats } from './bot-mention-prod'
import { pickBotName } from './lib/autonomy-handoff.mjs'
import type { TeamDbRow } from './team-chat-worker-autonomy-shared'

// BO-003 — mode resolve cho policy dispatch (precedent ORCA_CHAT_PERMISSION_MODE
// ở spawnHeadlessCaptain): 'company_strict' → strict, absent/giá trị lạ → legacy
// (fail-open giữ nguyên hành vi). Thuần nhận env để test.
export function resolveDispatchPolicyMode(
  env: Record<string, string | undefined> = process.env
): 'company_strict' | 'legacy' {
  return env.ORCA_DISPATCH_POLICY_MODE === 'company_strict' ? 'company_strict' : 'legacy'
}

// BO-003 — policy_version = `${mode}@1` (xây trong buildAuthorizeDispatch theo
// mode tại thời điểm tick): bump @N khi đổi NGHĨA quyết định (đổi
// threshold/edge decideDispatch map), không bump khi đổi code thuần.

// BO-003 — action cố định 'autonomy_cron': 1 intent cho CẢ 2 đường dispatch
// (headless spawn + bot hand-off) vì cả hai đều đi qua cron loop spawn branch
// (plan §22.4) — reader nhìn decision trước claim, không phân biệt đường chạy.
const DISPATCH_ACTION_AUTONOMY_CRON = 'autonomy_cron'

// BO-003 — dependency reader dùng default exec (spawnSync RATE_LIMIT_BIN →
// linear-state runCli) = prod wiring có sẵn theo dependency-contract.mjs;
// không tự chế exec ở đây (spec: copy pattern prod nếu có).
export function buildAuthorizeDispatch(log: (m: string) => void) {
  const reader = createDependencyReader({})
  return async (
    room: string,
    ticket: TeamDbRow
  ): Promise<{ allow: boolean; reason: string; intentId: string | null }> => {
    const mode = resolveDispatchPolicyMode()
    const policyVersion = `${mode}@1`
    let result
    try {
      // reader đọc ticket.dependsOn (camelCase); row SQL có depends_on — map.
      result = await reader({ ...ticket, dependsOn: ticket.depends_on ?? undefined })
    } catch (err) {
      log(
        `[autonomy-cron] dependency reader throw → snapshot unknown: ${err && (err as Error).message}`
      )
      result = {
        state: 'unknown',
        reason: String(err && (err as Error).message),
        checkedAt: Date.now()
      }
    }
    // DependencySnapshot TS có đủ 3 field; variant not_required của BO-002A
    // DependencyResult KHÔNG kèm blockers/checkedAt → normalize.
    const snapshot: DependencySnapshot = {
      state: result.state,
      blockers: result.state === 'known' ? result.blockers : [],
      checkedAt: result.checkedAt ?? Date.now()
    }
    const policy = decideDispatch(result, { mode })
    const input = {
      ticketId: String(ticket.id),
      action: DISPATCH_ACTION_AUTONOMY_CRON,
      actorBotId: pickBotName(botSeats(room)) ?? null,
      targetBotId: null,
      resourceScope: '[]',
      policyVersion,
      dependencySnapshot: JSON.stringify(snapshot),
      actor: 'autonomy_cron'
    }
    if (!policy.allow) {
      const intent = createDeniedDispatchIntent(input, policy.reason)
      return { allow: false, reason: policy.reason, intentId: intent.intentId }
    }
    const intent = createAuthorizedDispatchIntent(input)
    return { allow: true, reason: policy.reason, intentId: intent.intentId }
  }
}
