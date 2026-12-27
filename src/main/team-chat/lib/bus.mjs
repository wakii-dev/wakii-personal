// Team chat bus (HOI-16 → cutover DB-only 10/11): SQLite team-chat.db là kho
// DUY NHẤT (CEO 10/11 — hết JSONL). Format tin giữ nguyên shape cũ:
//   {"at":<ms>,"from":"<tên>","role":"captain|worker|owner|system","channel":"<kênh>","text":"..."}
// Panel → storage 'team.chat.send' (single slot) → poller ghi DB + xoá slot.
// CLI (Captain/workers) → bin team-chat ghi DB qua python3 sqlite3.
// JSONL cũ chỉ còn là nguồn import một lần (forge-p2-import) — không ghi nữa.
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { chatDir } from './claude-root.mjs'
import { withTeamDb, appendMessageDb, readTailDb, readOlderDb } from './team-db.mjs'

// homeDir + chatDir chuyển sang claude-root (root resolver) — re-export giữ
// compat cho các importer cũ (kit-install, wakii-save, supervisor…).
export { homeDir, chatDir } from './claude-root.mjs'
// Đường dẫn JSONL cũ — CHỀ cho import/archive (forge-p2-import); không ai ghi nữa.
export const chatLog = join(chatDir, 'team-chat.jsonl') // ARCHIVE-PATH-ONLY

//appendLine ghi DB — dir không còn bắt buộc cho bus, giữ cho mirrorRoster ghi file khác.
mkdir(chatDir, { recursive: true }).catch(() => {})

// Cap byte tail dưới ngưỡng slot host PLUGIN_STORAGE_VALUE_MAX_BYTES (256KB,
// src/shared/plugins/plugin-host-api.ts) — vượt là host từ chối storage.set
// âm thầm → panel đứng hình từ snapshot cũ (bug 8/11 tối).
export const TAIL_MAX_JSON_BYTES = 240 * 1024
export const readTail = async () => {
  try {
    let out = []
    withTeamDb((db) => {
      out = readTailDb(db, TAIL_MAX_JSON_BYTES)
    })
    return out
  } catch {
    return []
  }
}

// Trang tin CŨ HƠN beforeAt của 1 room (infinite scroll): mới nhất gần beforeAt
// trước, tối đa limit dòng, sắp tăng at — panel prepend rồi giữ scroll anchor.
export const readOlder = async (channel, beforeAt, limit = 200) => {
  try {
    let out = []
    withTeamDb((db) => {
      out = readOlderDb(db, normalizeChannel(channel), beforeAt, limit)
    })
    return out
  } catch {
    return []
  }
}

export const normalizeChannel = (raw) => {
  let ch = String(raw || '')
    .trim()
    .replace(/^#+/, '')
    .toLowerCase()
  ch = ch.replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '')
  return ch || 'general'
}

export const appendLine = async (msg) => {
  await mkdir(chatDir, { recursive: true })
  withTeamDb((db) =>
    appendMessageDb(db, {
      channel: normalizeChannel(msg.channel).slice(0, 32).replace(/-+$/, ''),
      from: String(msg.from || 'unknown').slice(0, 40),
      role: String(msg.role || 'system').slice(0, 12),
      text: String(msg.text || '').slice(0, 4000),
      at: Date.now()
    })
  )
}
