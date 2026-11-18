// Bug 18/11 — write fail phải NỔ thay vì trả merged như đã ghi. Root cause
// lớp store: withTeamDbVal nuốt mọi lỗi (fallback false) và
// setBuiltinAutonomySettings bỏ qua fallback đó → IPC handler trả
// {ok:true, settings enabled:false} trong khi kv vẫn enabled:true → panel
// hiện OFF, poll vẫn chạy. File này chạy trong PROCESS RIÊNG (vitest isolate)
// với team-chat dir không ghi được TRƯỚC module eval → dbSingleton luôn null.
import { chmodSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'

const tmpBase = mkdtempSync(join(tmpdir(), 'team-chat-writefail-'))
// Dir tồn tại nhưng không ghi được → initTeamDb mở/tạo DB fail → getTeamDb
// trả null → withTeamDbVal rơi fallback false (lỗi bị nuốt ở layer dưới).
const chatDir = join(tmpBase, 'appdata', 'team-chat')
mkdirSync(chatDir, { recursive: true })
chmodSync(chatDir, 0o555)
process.env.ORCA_APP_DATA = join(tmpBase, 'appdata')
process.env.WAKII_CLAUDE_HOME = join(tmpBase, 'claude-home')

afterAll(() => {
  try {
    chmodSync(chatDir, 0o755)
  } catch {
    /* best-effort */
  }
  delete process.env.ORCA_APP_DATA
  delete process.env.WAKII_CLAUDE_HOME
  rmSync(tmpBase, { recursive: true, force: true })
})

describe('setBuiltinAutonomySettings write-fail contract', () => {
  it('DB không ghi được → setBuiltinAutonomySettings phải throw (không trả merged như đã ghi)', async () => {
    const mod = await import('./builtin-autonomy-settings')
    let threw: unknown = null
    try {
      mod.setBuiltinAutonomySettings('orca', { enabled: false })
    } catch (e) {
      threw = e
    }
    // RED 18/11: hiện trả merged im lặng → handler ok:true, panel tưởng đã lưu.
    expect(threw, 'write fail phải surface ra caller thay vì nuốt').toBeInstanceOf(Error)
  })
})
