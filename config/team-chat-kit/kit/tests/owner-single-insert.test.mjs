#!/usr/bin/env node
// 1 lần send owner từ panel → DB đúng 1 row sender='CEO' dù tick consume chậm
// (bug thật 12/11: 2 đường insert cũ appendLine+insertMessage ghi ×2; host cũ
// chạy snapshot cũ vẫn tái diễn → guard debounce theo room+from+text trong
// cửa sổ 3s chặn bản trùng có `at` khác — double-Enter/panel repost).
// Isolate: HOME + WAKII_CLAUDE_HOME + ORCA_APP_DATA trỏ tmp — KHÔNG đụng DB thật.
// Chạy: node kit/tests/owner-single-insert.test.mjs
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { DatabaseSync } from 'node:sqlite'

const PLUGIN = join(dirname(fileURLToPath(import.meta.url)), '..')
const root = mkdtempSync(join(tmpdir(), 'tc-owner-ins-'))
process.env.HOME = root
process.env.WAKII_CLAUDE_HOME = join(root, '.claude')
process.env.ORCA_APP_DATA = join(root, 'appdata')

try {
  const { initTeamDb, upsertRoom, defaultDbPath } = await import(join(PLUGIN, '..', 'lib', 'team-db.mjs'))
  const { createOwnerSendGate } = await import(join(PLUGIN, '..', 'main.mjs'))
  const dbPath = defaultDbPath()
  initTeamDb(dbPath)
  upsertRoom(new DatabaseSync(dbPath), { id: 'orca', worktree: join(root, 'wt') })

  const storage = {}
  const orca = {
    log() {},
    host: {
      call: async (method, args) => {
        if (method === 'storage.get') return { value: storage[args.key] ?? null }
        if (method === 'storage.set') { storage[args.key] = args.value; return { ok: true } }
        return null
      },
    },
  }
  const consume = createOwnerSendGate({ dupWindowMs: 3000 })
  const send = (item) => { storage['team.chat.send'] = item; return consume(orca) }
  const ceoRows = () => new DatabaseSync(dbPath)
    .prepare("SELECT id, sender, ts FROM messages WHERE sender = 'CEO' ORDER BY id").all()
  const text = 'dùng worker khác làm luôn'
  const t0 = Date.now()

  // 1) 1 lần send → đúng 1 row CEO
  await send({ at: t0, from: 'CEO', role: 'owner', channel: 'orca', text })
  let rows = ceoRows()
  if (rows.length !== 1) throw new Error(`1) 1 send owner → ${rows.length} row CEO (mong 1): ${JSON.stringify(rows)}`)
  if (rows[0].ts !== t0) throw new Error(`1) row ts ${rows[0].ts} ≠ item at ${t0}`)

  // 2) tin trùng lặp có `at` khác trong cửa sổ debounce (double-send/panel repost
  //    ~1.5-2.5s — mẫu thật từ audit.log 12/11) → vẫn 1 row, slot vẫn được clear
  await send({ at: t0 + 1500, from: 'CEO', role: 'owner', channel: 'orca', text })
  rows = ceoRows()
  if (rows.length !== 1) throw new Error(`2) repost trong cửa sổ debounce → ${rows.length} row CEO (mong 1)`)
  if (storage['team.chat.send'] !== null) throw new Error('2) slot team.chat.send phải được clear sau consume')

  // 3) tick consume chậm: cùng item được set lại (cùng `at`) → vẫn 1 row
  await send({ at: t0, from: 'CEO', role: 'owner', channel: 'orca', text })
  rows = ceoRows()
  if (rows.length !== 1) throw new Error(`3) item set lại cùng at → ${rows.length} row CEO (mong 1)`)

  // 4) tin KHÁC sau cửa sổ debounce → insert bình thường (2 rows, text khác nhau)
  await send({ at: t0 + 4000, from: 'CEO', role: 'owner', channel: 'orca', text: 'check' })
  rows = ceoRows()
  if (rows.length !== 2) throw new Error(`4) tin mới sau cửa sổ → ${rows.length} row CEO (mong 2)`)
  const last = JSON.parse(new DatabaseSync(dbPath)
    .prepare('SELECT payload FROM messages WHERE sender = ? ORDER BY id DESC LIMIT 1').get('CEO').payload)
  if (last.text !== 'check') throw new Error(`4) tin mới sai nội dung: ${last.text}`)

  console.log('owner-single-insert: XANH — 1 send owner = 1 row CEO, debounce chặn repost, tin mới vẫn qua')
  process.exit(0)
} catch (e) {
  console.error('owner-single-insert: ĐỎ — ' + ((e && e.message) || e))
  process.exitCode = 1
} finally {
  try { rmSync(root, { recursive: true, force: true }) } catch { /* tmp best-effort */ }
}
