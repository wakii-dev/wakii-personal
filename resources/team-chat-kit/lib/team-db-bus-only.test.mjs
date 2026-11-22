// Cutover DB-only (CEO 10/11): bus appendLine ghi CHỈ SQLite — hết JSONL.
// DB hỏng → appendLine không chết luồng (best-effort, tin rơi — bins send fail-loud bù).
// DB lành → tin vào messages, room tự tạo (FK pass); readTail/readOlder đọc DB.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'

let home
let appData
let appendLine
let readTail
let chatLog
let dbPath

beforeAll(async () => {
  home = mkdtempSync(join(tmpdir(), 'team-db-only-'))
  appData = join(home, 'appdata')
  dbPath = join(appData, 'team-chat', 'team-chat.db')
  process.env.HOME = home
  // ORCA_APP_DATA sai NGAY ĐẦU: parent là FILE → init fail → appendLine phải no-throw.
  writeFileSync(join(home, 'blocker'), 'x')
  process.env.ORCA_APP_DATA = join(home, 'blocker', 'nope')
  ;({ appendLine, readTail, chatLog } = await import('./bus.mjs'))
})

afterAll(() => {
  delete process.env.ORCA_APP_DATA
  delete process.env.HOME
  rmSync(home, { recursive: true, force: true })
})

describe('bus DB-only', () => {
  it('DB hỏng — appendLine không throw, JSONL KHÔNG được ghi (hết JSON writer)', async () => {
    await expect(appendLine({ from: 'mason', role: 'worker', channel: 'dev', text: 'tin 1' }))
      .resolves.toBeUndefined()
    expect(existsSync(chatLog)).toBe(false)
  })

  it('DB lành — tin vào messages, room tự tạo (FK pass), readTail trả đúng shape JSONL cũ', async () => {
    process.env.ORCA_APP_DATA = appData
    await appendLine({ from: 'mason', role: 'worker', channel: 'dev-cli', text: 'tin 2' })
    const db = new DatabaseSync(dbPath)
    const msgs = db.prepare("SELECT m.*, r.status room_status FROM messages m JOIN rooms r ON r.id = m.room WHERE m.room = 'dev-cli'").all()
    expect(msgs).toHaveLength(1)
    expect(JSON.parse(msgs[0].payload).text).toBe('tin 2')
    expect(msgs[0].room_status).toBe('open')
    db.close()
    const tail = await readTail()
    expect(tail).toHaveLength(1)
    const m = JSON.parse(tail[0])
    expect(m).toEqual({ at: m.at, from: 'mason', role: 'worker', channel: 'dev-cli', text: 'tin 2' })
  })

  it('tin 1 (ghi khi DB hỏng) KHÔNG hồi sinh — best-effort không retry hàng cũ', () => {
    const db = new DatabaseSync(dbPath)
    expect(db.prepare("SELECT COUNT(*) c FROM messages WHERE room = 'dev'").get().c).toBe(0)
    db.close()
  })
})
