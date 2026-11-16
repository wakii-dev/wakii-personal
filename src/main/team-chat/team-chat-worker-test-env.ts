// Test bootstrap for team-chat worker tests. Must be the FIRST static import
// of a test file: the bun-shared module runner inlines dynamic imports (tick →
// bus.mjs) during module evaluation, before any test body runs, and bus.mjs
// mkdirs chatDir at load — so ORCA_APP_DATA + WAKII_CLAUDE_HOME must already
// point at a temp home by then (real-agent-home write guard).
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const tmpBase = mkdtempSync(join(tmpdir(), 'team-chat-worker-'))
process.env.ORCA_APP_DATA = join(tmpBase, 'appdata')
process.env.WAKII_CLAUDE_HOME = join(tmpBase, 'claude-home')

export function cleanupTeamChatWorkerTestEnv(): void {
  delete process.env.ORCA_APP_DATA
  delete process.env.WAKII_CLAUDE_HOME
  rmSync(tmpBase, { recursive: true, force: true })
}
