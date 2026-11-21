// Feature B SF-2 — DONE hook ghi MEMORY host-side: done bin --lesson đẩy kv
// queue trong team-chat.db, host (main process claim room) ghi 1 dòng fact
// date + provenance rồi xoá entry (design docs/superpowers/specs/
// 2026-11-21-design-feature-b.md mục 2.2/2.3). Port thuần record pattern
// bot-memory-record (~replaceText precondition + retry 3) — không import bots
// runtime; history JSONL đủ undo (pattern bot-memory-history).
import { randomUUID } from 'node:crypto'
import { appendFile, mkdir } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { getTeamKv, setTeamKv, withTeamDbVal } from './lib/team-db.mjs'
import type { TeamDb } from './team-chat-worker-autonomy-shared'
import { normalizeSeatId, seatHomesRoot } from './seat-home'
import { BOT_MEMORY_SEED, localBotHomeFilesystem } from '../bots/bot-home'
import {
  addBotMemoryFact,
  botMemoryChange,
  botMemoryDate,
  countBotMemoryLines
} from '../../shared/bot-memory-lines'
import type { BotMemoryChange } from '../../shared/bot-memory-lines'

export const seatMemoryQueueKey = (seatId: string): string => `team.chat.memory.queue.${seatId}`
export const seatMemoryTidyKey = (seatId: string): string => `team.chat.memory.tidy.${seatId}`

// Threshold tidy = 120% cap 200 (design mục 1.3).
const MEMORY_TIDY_THRESHOLD = 240
const REWRITE_ATTEMPTS = 3

export type SeatMemoryLesson = {
  lesson: string
  room: string
  ticketId?: string
  at?: number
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

  const memoryPathOf = (seatId: string): string =>
    join(seatHomesRoot(), normalizeSeatId(seatId), 'MEMORY.md')
  const historyPathOf = (seatId: string): string =>
    join(
      dirname(seatHomesRoot()),
      'memory-history',
      `${encodeURIComponent(normalizeSeatId(seatId))}.jsonl`
    )

  // Row history đủ added/removed để undo (bot-memory-history pattern); lỗi ghi
  // history không bao giờ fail thay đổi MEMORY.
  const noteHistory = async (seatId: string, made: BotMemoryChange): Promise<void> => {
    const row = {
      id: randomUUID(),
      at: Date.now(),
      by: { kind: 'host' },
      added: made.added,
      removed: made.removed,
      undoable: true
    }
    await mkdir(dirname(historyPathOf(seatId)), { recursive: true })
    await appendFile(historyPathOf(seatId), `${JSON.stringify(row)}\n`, 'utf8').catch(() => {})
  }

  /** 1 fact = 1 lần change: readText → addBotMemoryFact (date + provenance
   *  room do HOST tag) → replaceText precondition retry 3 → history → tidy
   *  mark khi vượt ngưỡng 240. */
  const recordFact = async (seatId: string, lesson: SeatMemoryLesson): Promise<void> => {
    const path = memoryPathOf(seatId)
    const date = botMemoryDate(new Date(lesson.at ?? Date.now()))
    const text = `${lesson.lesson} · from: ${lesson.room}${lesson.ticketId ? `#${lesson.ticketId}` : ''}`
    let missing = false
    for (let attempt = 0; attempt < REWRITE_ATTEMPTS; attempt += 1) {
      const current = await fs.readText(path)
      const base = current ?? BOT_MEMORY_SEED
      const next = addBotMemoryFact(base, text, date)
      missing = current === null
      const wrote =
        current === null
          ? await fs.writeText(path, next, { exclusive: true })
          : next === current || (await fs.replaceText(path, current, next))
      if (wrote) {
        await noteHistory(seatId, botMemoryChange(base, next))
        if (countBotMemoryLines(next) >= MEMORY_TIDY_THRESHOLD) {
          writeTeamKvOrThrow((db: TeamDb) => {
            setTeamKv(db, seatMemoryTidyKey(seatId), '1')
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
    }
  }
}
