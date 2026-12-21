// Test bootstrap for team-chat worker tests. Must be the FIRST static import
// of a test file: the bun-shared module runner inlines dynamic imports (tick →
// bus.mjs) during module evaluation, before any test body runs, and bus.mjs
// mkdirs chatDir at load — so ORCA_APP_DATA + WAKII_CLAUDE_HOME must already
// point at a temp home by then (real-agent-home write guard). team-db import
// phải ĐỘNG (trong hook) — import tĩnh ở đây làm claude-root/bus evaluate
// TRƯỚC khi env tmp set → chatDir cache vào real home → guard nổ.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { beforeEach, expect } from 'vitest'

let tmpBase = mkdtempSync(join(tmpdir(), 'team-chat-worker-'))
process.env.ORCA_APP_DATA = join(tmpBase, 'appdata')
process.env.WAKII_CLAUDE_HOME = join(tmpBase, 'claude-home')

// Feature C suite (khai ④ DONE 21/11) giả định DB fresh per test — assert
// absence trên key dùng chung trong file (dedupe req-1, seat map miss, claim
// nấu). Chỉ reset trong ĐÚNG 4 file C: suite B (autonomy…) seed state dùng
// chéo test — reset toàn cục phá chúng (regression chốt 21/11).
const FRESH_DB_PER_TEST_FILES = [
  'bot-seat-map.test.ts',
  'bot-mention-tick-section.test.ts',
  'bot-mention-prod-claimed.test.ts',
  'bot-mention-handoff-host.test.ts',
  'bot-mention-turn-end-reply.test.ts',
  'bot-seat-reconcile.test.ts',
  'room-access-request-adapter.test.ts'
]
beforeEach(() => {
  const testPath = expect.getState().testPath ?? ''
  if (!FRESH_DB_PER_TEST_FILES.some((file) => testPath.endsWith(file))) {
    return
  }
  return import('./lib/team-db.mjs').then(({ resetTeamDbForTest }) => {
    resetTeamDbForTest()
    rmSync(tmpBase, { recursive: true, force: true })
    tmpBase = mkdtempSync(join(tmpdir(), 'team-chat-worker-'))
    process.env.ORCA_APP_DATA = join(tmpBase, 'appdata')
    process.env.WAKII_CLAUDE_HOME = join(tmpBase, 'claude-home')
  })
})

export function cleanupTeamChatWorkerTestEnv(): void {
  delete process.env.ORCA_APP_DATA
  delete process.env.WAKII_CLAUDE_HOME
  rmSync(tmpBase, { recursive: true, force: true })
}
