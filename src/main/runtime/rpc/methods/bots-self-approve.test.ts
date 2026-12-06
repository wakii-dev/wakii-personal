// Toggle P1-1 (item 21) — permission test bắt buộc (security CAO): bot/agent tự set
// selfApprove → TỪ CHỐI; owner (desktop) → cho qua. Schema: boolean optional.
import { describe, expect, it } from 'vitest'
import { selfApproveSetterGate } from './bots-caller-gates'
import { BotUpdate } from '../../../../shared/rpc-contract/bots-params'

const AGENT_CALLER = { caller: { kind: 'local-cli' as const } }
const OWNER_CALLER = { caller: { kind: 'desktop' as const } }

describe('selfApprove setter gate (item 21 P1-1)', () => {
  it('actor bot/agent tự set → từ chối (không tự cấp quyền tự quyết)', () => {
    expect(() => selfApproveSetterGate(AGENT_CALLER as never)).toThrow(
      /Only your owner can turn selfApprove/
    )
  })

  it('owner caller → cho qua không throw', () => {
    expect(() => selfApproveSetterGate(OWNER_CALLER as never)).not.toThrow()
  })
})

describe('selfApprove schema boolean optional (backward-compat)', () => {
  const params = (updates: Record<string, unknown>) =>
    BotUpdate.parse({ botId: 'bot_1', updates })

  it('true hợp lệ (ON)', () => {
    expect(params({ selfApprove: true }).updates.selfApprove).toBe(true)
  })

  it('false hợp lệ (OFF — literal(true) cũ từ chối, toggle cần)', () => {
    expect(params({ selfApprove: false }).updates.selfApprove).toBe(false)
  })

  it('vắng mặt = OFF (undefined)', () => {
    expect(params({}).updates.selfApprove).toBeUndefined()
  })
})
