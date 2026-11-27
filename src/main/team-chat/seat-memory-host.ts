// Feature B SF-2 — DONE hook ghi MEMORY host-side: done bin --lesson đẩy kv
// queue trong team-chat.db, host (main process claim room) ghi 1 dòng fact
// date + provenance rồi xoá entry (design docs/superpowers/specs/
// 2026-11-21-design-feature-b.md mục 2.2/2.3). Port thuần record pattern
// bot-memory-record (~replaceText precondition + retry 3) — không import bots
// runtime; history JSONL đủ undo (pattern bot-memory-history).
// SF-3/SF-4 — mở rộng: view ghế cho Member Card (seatHome.get), set SOUL,
// forget/undo fact, listHistory, tidyNow (prune-oldest 20 dòng — LLM seam không
// rẻ, fallback đúng design mục 2.3: history đầy đủ nên prune luôn undo được).
// File ops (history/rewrite/tidy batch) sống ở seat-memory-card-ops.ts.
import { randomUUID } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { getTeamKv, setTeamKv, withTeamDbVal } from './lib/team-db.mjs'
import type { TeamDb } from './team-chat-worker-autonomy-shared'
import { assertSeatOwnsHome, normalizeSeatId, seatHomesRoot, seatMemoryPathOf } from './seat-home'
import { BOT_MEMORY_SEED, localBotHomeFilesystem } from '../bots/bot-home'
import {
  addBotMemoryFact,
  applyBotMemoryChange,
  BOT_MEMORY_INDEX_LINE_CAP,
  botMemoryChange,
  botMemoryDate,
  countBotMemoryLines,
  parseBotMemoryFacts
} from '../../shared/bot-memory-lines'
import type { BotMemoryChange } from '../../shared/bot-memory-lines'
import {
  factsOf,
  forgetOldestBatch,
  noteHistory,
  readHistoryRows,
  rewriteMemory
} from './seat-memory-card-ops'
import type { SeatHistoryRow } from './seat-memory-card-ops'

export const seatMemoryQueueKey = (seatId: string): string => `team.chat.memory.queue.${seatId}`
// HOI-84: tidy mark mang chiều room (tidy.<seat>.<room>) — mark legacy không
// room (tidy.<seat>) giữ nguyên cho Member Card + dữ liệu cũ.
export const seatMemoryTidyKey = (seatId: string, room?: string): string => {
  const dir = normalizeSeatId(room ?? '')
  return dir ? `team.chat.memory.tidy.${seatId}.${dir}` : `team.chat.memory.tidy.${seatId}`
}

// Threshold tidy = 120% cap 200 (design mục 1.3).
export const MEMORY_TIDY_THRESHOLD = 240
const REWRITE_ATTEMPTS = 3

export type SeatMemoryLesson = {
  lesson: string
  room: string
  ticketId?: string
  at?: number
}

export type SeatHomeView = {
  soul: string | null
  facts: string[]
  count: number
  cap: number
  needsTidy: boolean
}

type QueueEntry = SeatMemoryLesson

// FIX-2 P1-2 (warden, pattern teamdb-val-swallows 18/11): withTeamDbVal nuốt
// lỗi write → lesson mất im lặng / entry tưởng xoá mà còn (duplicate fact tick
// sau). Mọi GHI kv qua wrapper này — fallback trả về ⇒ throw fail-loud.
const KV_WRITE_FAILED = Symbol('kv-write-failed')
const writeTeamKvOrThrow = (fn: (db: TeamDb) => unknown): void => {
  const result = withTeamDbVal(fn, KV_WRITE_FAILED)
  if (result === KV_WRITE_FAILED) {
    throw new Error('team-db kv write failed')
  }
}

/** FIFO queue trong team-chat.db — bền: terminal chết giữa chừng sau khi
 *  enqueue không mất bài học, host nhặt lần tick kế. */
export function enqueueSeatMemoryLesson(seatId: string, entry: SeatMemoryLesson): void {
  writeTeamKvOrThrow((db: TeamDb) => {
    const queue = getTeamKv(db, seatMemoryQueueKey(seatId))
    const next: QueueEntry[] = Array.isArray(queue) ? [...queue, entry] : [entry]
    setTeamKv(db, seatMemoryQueueKey(seatId), next)
    return true
  })
}

export type SeatMemoryHost = {
  processQueue: (seatId: string) => Promise<void>
  /** SF-3 — view ghế cho Member Card: {soul, facts, count, cap, needsTidy}. Ghế chưa có home → null. */
  getSeatHome: (seatId: string) => Promise<SeatHomeView | null>
  /** SF-3 — owner sửa SOUL.md qua Member Card (ghi duy nhất app claim). */
  setSeatSoul: (seatId: string, text: string) => Promise<void>
  /** SF-3 — xoá 1 fact theo raw line text (idempotent: fact không còn → no-op). */
  forgetFact: (seatId: string, factText: string) => Promise<void>
  /** SF-3 — undo 1 history row theo id (apply inverse added/removed). */
  undoRow: (seatId: string, rowId: string) => Promise<void>
  /** SF-3 — history rows, mới nhất đầu. */
  listHistory: (seatId: string) => Promise<SeatHistoryRow[]>
  /** SF-4 — tidy 1 lần: gom 20 dòng cũ nhất (prune-oldest), history đủ undo, xoá mark. Chưa claim → no-op.
   *  HOI-84: room cho → tidy file room đó + mark room; không room → legacy cấp ghế như cũ. */
  tidyNow: (seatId: string, room?: string) => Promise<void>
}

export function createSeatMemoryHost(options: { claimed: () => boolean }): SeatMemoryHost {
  const fs = localBotHomeFilesystem
  // Ghi xếp hàng tuần tự per seat (after pattern) — 2 room DONE cùng lúc không
  // ghi đè nhau; step sau vẫn chạy khi step trước nổ.
  const chains = new Map<string, Promise<unknown>>()
  const after = (seatId: string, step: () => Promise<void>): Promise<void> => {
    const run = (chains.get(seatId) ?? Promise.resolve()).then(step, step)
    chains.set(
      seatId,
      run.catch(() => {})
    )
    return run
  }

  const seatFolderOf = (seatId: string): string => join(seatHomesRoot(), normalizeSeatId(seatId))
  // HOI-84: memory file theo room hiện hành; room trống → legacy cấp ghế.
  const memoryPathOf = (seatId: string, room?: string): string => seatMemoryPathOf(seatId, room)
  const soulPathOf = (seatId: string): string => join(seatFolderOf(seatId), 'SOUL.md')
  const historyPathOf = (seatId: string): string =>
    join(
      dirname(seatHomesRoot()),
      'memory-history',
      `${encodeURIComponent(normalizeSeatId(seatId))}.jsonl`
    )

  const mustClaim = (): void => {
    if (!options.claimed()) {
      throw new Error('not_claimed')
    }
  }

  const clearTidyMark = (key: string): void => {
    writeTeamKvOrThrow((db: TeamDb) => {
      db.prepare('DELETE FROM kv WHERE key = ?').run(key)
      return true
    })
  }

  const tidyMarked = (seatId: string): boolean =>
    withTeamDbVal((db: TeamDb) => getTeamKv(db, seatMemoryTidyKey(seatId)) === '1', false)

  const rewrite = (
    seatId: string,
    kind: 'host' | 'undo' | 'tidy',
    transform: (current: string) => { next: string; change: BotMemoryChange } | null,
    path: string = memoryPathOf(seatId)
  ): Promise<void> => rewriteMemory(fs, path, historyPathOf(seatId), kind, randomUUID(), transform)

  /** 1 fact = 1 lần change: readText → addBotMemoryFact (date + provenance
   *  room do HOST tag) → replaceText precondition retry 3 → history → tidy
   *  mark khi vượt ngưỡng 240.
   *  HOI-84: ghi vào file đúng room của entry; room dùng lần đầu (chưa có file)
   *  seed từ MEMORY legacy cấp ghế — dữ liệu cũ không mất, legacy giữ nguyên. */
  const recordFact = async (seatId: string, lesson: SeatMemoryLesson): Promise<void> => {
    const room = normalizeSeatId(lesson.room ?? '')
    const path = memoryPathOf(seatId, room || undefined)
    const tidyKey = seatMemoryTidyKey(seatId, room || undefined)
    const date = botMemoryDate(new Date(lesson.at ?? Date.now()))
    const text = `${lesson.lesson} · from: ${lesson.room}${lesson.ticketId ? `#${lesson.ticketId}` : ''}`
    let missing = false
    for (let attempt = 0; attempt < REWRITE_ATTEMPTS; attempt += 1) {
      const current = await fs.readText(path)
      const base =
        current ??
        (room ? ((await fs.readText(memoryPathOf(seatId))) ?? BOT_MEMORY_SEED) : BOT_MEMORY_SEED)
      const next = addBotMemoryFact(base, text, date)
      missing = current === null
      if (current === null && room) {
        await mkdir(dirname(path), { recursive: true })
      }
      const wrote =
        current === null
          ? await fs.writeText(path, next, { exclusive: true })
          : next === current || (await fs.replaceText(path, current, next))
      if (wrote) {
        await noteHistory(historyPathOf(seatId), botMemoryChange(base, next), 'host', randomUUID())
        if (countBotMemoryLines(next) >= MEMORY_TIDY_THRESHOLD) {
          writeTeamKvOrThrow((db: TeamDb) => {
            setTeamKv(db, tidyKey, '1')
            return true
          })
        }
        return
      }
    }
    throw new Error(
      missing ? 'Could not write MEMORY.md; try again.' : 'MEMORY.md kept changing; try again.'
    )
  }

  const readQueue = (seatId: string): QueueEntry[] => {
    const queue = withTeamDbVal((db: TeamDb) => getTeamKv(db, seatMemoryQueueKey(seatId)), null)
    return Array.isArray(queue) ? (queue as QueueEntry[]) : []
  }

  return {
    /** Nhặt queue FIFO của 1 seat: entry xoá khỏi queue CHỈ sau khi ghi OK —
     *  fail giữ entry cho tick kế. App chưa claim room → không consume. */
    processQueue: (seatId: string): Promise<void> => {
      if (!options.claimed()) {
        return Promise.resolve()
      }
      return after(seatId, async () => {
        for (;;) {
          const entries = readQueue(seatId)
          if (entries.length === 0) {
            return
          }
          const [head, ...rest] = entries
          await recordFact(seatId, head)
          writeTeamKvOrThrow((db: TeamDb) => {
            setTeamKv(db, seatMemoryQueueKey(seatId), rest)
            return true
          })
        }
      })
    },

    getSeatHome: async (seatId: string): Promise<SeatHomeView | null> => {
      const id = normalizeSeatId(seatId)
      if (!id) {
        return null
      }
      let soul: string | null = null
      let memory: string | null = null
      try {
        soul = await readFile(soulPathOf(id), 'utf8')
      } catch {
        soul = null
      }
      try {
        memory = await readFile(memoryPathOf(id), 'utf8')
      } catch {
        memory = null
      }
      if (soul === null && memory === null) {
        return null // ghế chưa có home — Member Card member thường
      }
      const count = memory === null ? 0 : countBotMemoryLines(memory)
      return {
        soul,
        facts: memory === null ? [] : factsOf(memory),
        count,
        cap: BOT_MEMORY_INDEX_LINE_CAP,
        needsTidy: tidyMarked(id) || count >= MEMORY_TIDY_THRESHOLD
      }
    },

    setSeatSoul: async (seatId: string, text: string): Promise<void> => {
      mustClaim()
      const id = normalizeSeatId(seatId)
      if (!id) {
        throw new Error('seat_id_required')
      }
      const folder = seatFolderOf(id)
      await assertSeatOwnsHome(folder, id)
      await mkdir(folder, { recursive: true })
      await writeFile(soulPathOf(id), text, 'utf8')
    },

    forgetFact: async (seatId: string, factText: string): Promise<void> => {
      mustClaim()
      return after(seatId, () =>
        rewrite(seatId, 'host', (current) => {
          const rawLines = current.split(/\r?\n/)
          const facts = parseBotMemoryFacts(current)
          const target = facts.find((f) => rawLines[f.line] === factText)
          if (!target) {
            return null // idempotent: fact không còn → no-op
          }
          const next = applyBotMemoryChange(current, {
            added: [],
            removed: [{ line: rawLines[target.line], after: null }]
          })
          return { next, change: botMemoryChange(current, next) }
        })
      )
    },

    undoRow: async (seatId: string, rowId: string): Promise<void> => {
      mustClaim()
      return after(seatId, async () => {
        const rows = await readHistoryRows(historyPathOf(seatId))
        const row = rows.find((r) => r.id === rowId && r.undoable)
        if (!row) {
          throw new Error('history_row_not_found')
        }
        await rewrite(seatId, 'undo', (current) => {
          const next = applyBotMemoryChange(current, { added: row.removed, removed: row.added })
          if (next === current) {
            return null
          }
          return { next, change: botMemoryChange(current, next) }
        })
      })
    },

    listHistory: (seatId: string): Promise<SeatHistoryRow[]> =>
      readHistoryRows(historyPathOf(seatId)),

    tidyNow: (seatId: string, room?: string): Promise<void> => {
      // Chưa claim → no-op (app 2 read-only, design mục 4); manual button cũng
      // chỉ chạy bên app claim.
      if (!options.claimed()) {
        return Promise.resolve()
      }
      const dir = normalizeSeatId(room ?? '')
      const path = memoryPathOf(seatId, dir || undefined)
      return after(seatId, async () => {
        const memory = await fs.readText(path)
        if (memory === null) {
          clearTidyMark(seatMemoryTidyKey(seatId, dir || undefined))
          return
        }
        await rewrite(seatId, 'tidy', forgetOldestBatch, path)
        clearTidyMark(seatMemoryTidyKey(seatId, dir || undefined))
      })
    }
  }
}
