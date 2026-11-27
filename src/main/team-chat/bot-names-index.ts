// Seat-heal SLICE B — botNamesIndex tách từ bot-mention-prod.ts thành helper
// dùng chung (tick filter + hand-off heal cùng tra id→tên từ bot.json ở Bots
// root; task_600c33e3815e). Behavior giữ nguyên khi tách.
import { readdirSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

/** id → tên từ bot.json trong các Bots root khả dĩ (thường profile = userData;
 *  profile chuẩn = ~/.orca/bots — botsRootFolder §bot-home). Best-effort: root
 *  thiếu/folder thiếu bot.json bỏ qua, không chết tick. */
export function botNamesIndex(): Map<string, string> {
  const names = new Map<string, string>()
  const roots = [join(process.env.ORCA_APP_DATA ?? '', 'bots'), join(homedir(), '.orca', 'bots')]
  for (const root of roots) {
    let entries: { name: string; isDirectory(): boolean }[] = []
    try {
      entries = readdirSync(root, { withFileTypes: true })
    } catch {
      continue // root chưa tồn tại
    }
    for (const entry of entries) {
      if (!entry.isDirectory()) {
        continue
      }
      try {
        const raw = JSON.parse(readFileSync(join(root, entry.name, 'bot.json'), 'utf8')) as {
          id?: unknown
          name?: unknown
        }
        if (typeof raw.id === 'string' && typeof raw.name === 'string' && !names.has(raw.id)) {
          names.set(raw.id, raw.name)
        }
      } catch {
        // folder dở — bỏ qua
      }
    }
  }
  return names
}
