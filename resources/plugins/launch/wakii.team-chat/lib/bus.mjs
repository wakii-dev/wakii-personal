// Team chat bus (HOI-16): log JSONL là nguồn sự thật duy nhất.
// ~/.claude/chat/team-chat.jsonl — mọi thành viên ghi/đọc cùng format:
//   {"at":<ms>,"from":"<tên>","role":"captain|worker|owner|system","channel":"<kênh>","text":"..."}
// Panel → storage 'team.chat.send' (single slot) → poller append file + xoá slot.
// CLI (Captain/workers) → bin team-chat append thẳng file.
import { readFile, appendFile, mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { chatDir } from './claude-root.mjs'

// homeDir + chatDir chuyển sang claude-root (root resolver) — re-export giữ
// compat cho các importer cũ (kit-install, wakii-save, supervisor…).
export { homeDir, chatDir } from './claude-root.mjs'
export const chatLog = join(chatDir, 'team-chat.jsonl')

//appendLine mới mkdir — roomCmd/mirrorRoster ghi thẳng nên dir phải có sẵn
//từ activate, không thì create-room đầu tiên ENOENT fail âm thầm.
mkdir(chatDir, { recursive: true }).catch(() => {})

// FIFO 300 tin/room (CEO 3/11): đọc toàn bus, group theo room, giữ 300
// mới nhất mỗi room — tail tổng = ghép tất cả, sắp theo at.
// Cap byte JSON dưới ngưỡng slot host PLUGIN_STORAGE_VALUE_MAX_BYTES (256KB,
// src/shared/plugins/plugin-host-api.ts) — vượt là host từ chối storage.set
// âm thầm → panel đứng hình từ snapshot cũ (bug 8/11 tối: 4 room × FIFO 300
// = 295KB bị reject, slot giữ bản 17:22 mãi).
export const TAIL_MAX_JSON_BYTES = 240 * 1024
export const readTail = async () => {
  try {
    const raw = await readFile(chatLog, 'utf8')
    const lines = raw.split('\n').filter((l) => l.trim())
    if (!lines.length) return []
    const byRoom = new Map()
    for (const l of lines) {
      try {
        const m = JSON.parse(l)
        const ch = m.channel || 'general'
        if (!byRoom.has(ch)) byRoom.set(ch, [])
        byRoom.get(ch).push(l)
      } catch { /* skip dòng hỏng */ }
    }
    const result = []
    for (const [, msgs] of byRoom) {
      result.push(...msgs.slice(-300))
    }
    result.sort((a, b) => {
      try { return JSON.parse(a).at - JSON.parse(b).at } catch { return 0 }
    })
    // cắt CŨ NHẤT trước khi payload vượt cap — 1 tin tối đa ~4.2KB nên luôn ≥ 1 tin
    let total = 2
    let start = 0
    let overflow = false
    for (; start < result.length; start++) {
      total += Buffer.byteLength(result[start]) + 1
      if (total > TAIL_MAX_JSON_BYTES) {
        overflow = true
        break
      }
    }
    return overflow ? result.slice(start) : result
  } catch { return [] }
}

export const normalizeChannel = (raw) => {
  let ch = String(raw || '').trim().replace(/^#+/, '').toLowerCase()
  ch = ch.replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '')
  return ch || 'general'
}

export const appendLine = async (msg) => {
  await mkdir(chatDir, { recursive: true })
  const channel = normalizeChannel(msg.channel).slice(0, 32).replace(/-+$/, '')
  const line = JSON.stringify({
    at: Date.now(),
    from: String(msg.from || 'unknown').slice(0, 40),
    role: String(msg.role || 'system').slice(0, 12),
    channel,
    text: String(msg.text || '').slice(0, 4000)
  })
  await appendFile(chatLog, line + '\n')
}
