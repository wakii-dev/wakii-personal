// BO-003 — resolveDispatchPolicyMode thuần: 'company_strict' → strict;
// absent/giá trị lạ → legacy (fail-open, precedent ORCA_CHAT_PERMISSION_MODE).
// Import chain như team-chat-worker-cron-spawn-permission.test.ts: test-env
// ĐẦU TIÊN (bus.mjs mkdirs chatDir lúc module evaluate) → worker-cron.
import { cleanupTeamChatWorkerTestEnv } from './team-chat-worker-test-env'
import { afterAll, describe, expect, it } from 'vitest'
import { resolveDispatchPolicyMode } from './team-chat-worker-cron-dispatch'

afterAll(() => {
  cleanupTeamChatWorkerTestEnv()
})

describe('resolveDispatchPolicyMode (BO-003)', () => {
  it('env absent → legacy', () => {
    expect(resolveDispatchPolicyMode({})).toBe('legacy')
  })

  it("'company_strict' → company_strict", () => {
    expect(resolveDispatchPolicyMode({ ORCA_DISPATCH_POLICY_MODE: 'company_strict' })).toBe(
      'company_strict'
    )
  })

  it('giá trị lạ → legacy (fail-open)', () => {
    expect(resolveDispatchPolicyMode({ ORCA_DISPATCH_POLICY_MODE: 'nonsense' })).toBe('legacy')
  })
})
