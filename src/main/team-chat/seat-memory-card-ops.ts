// Feature B SF-3/SF-4 — file ops seat memory cho Member Card + tidy (tách khỏi
// seat-memory-host.ts né max-lines 300): history JSONL đủ undo (pattern
// bot-memory-history), rewrite pattern replaceText precondition + retry, batch
// prune-oldest cho tidy (applyBotMemoryChange match theo fact key — xoá tuần
// tự bằng forgetBotMemoryFact sai khi index trôi sau mỗi lần xoá).
import { appendFile, mkdir, readFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import {
  applyBotMemoryChange,
  botMemoryChange,
  parseBotMemoryFacts
} from '../../shared/bot-memory-lines'
import type { BotMemoryChange } from '../../shared/bot-memory-lines'

export type SeatHistoryKind = 'host' | 'undo' | 'tidy'

export type SeatHistoryRow = {
  id: string
  at: number
  by: { kind: SeatHistoryKind }
  added: BotMemoryChange['added']
  removed: BotMemoryChange['removed']
  undoable: boolean
}

export const MEMORY_TIDY_BATCH = 20

export type BotHomeFs = {
  readText: (path: string) => Promise<string | null>
  writeText: (path: string, text: string, opts?: { exclusive?: boolean }) => Promise<boolean>
  replaceText: (path: string, before: string, after: string) => Promise<boolean>
}

/** Ghi 1 history row (lỗi ghi history không bao giờ fail thay đổi MEMORY). */
export async function noteHistory(
  path: string,
  made: BotMemoryChange,
  kind: SeatHistoryKind,
  rowId: string
): Promise<SeatHistoryRow> {
  const row: SeatHistoryRow = {
    id: rowId,
    at: Date.now(),
    by: { kind },
    added: made.added,
    removed: made.removed,
    undoable: true
  }
  await mkdir(dirname(path), { recursive: true })
  await appendFile(path, `${JSON.stringify(row)}\n`, 'utf8').catch(() => {})
  return row
}

export async function readHistoryRows(path: string): Promise<SeatHistoryRow[]> {
  let text: string | null = null
  try {
    text = await readFile(path, 'utf8')
  } catch {
    return []
  }
  const rows: SeatHistoryRow[] = []
  for (const line of text.split('\n')) {
    if (!line.trim()) {
      continue
    }
    try {
      const parsed = JSON.parse(line) as SeatHistoryRow
      if (parsed && typeof parsed === 'object' && typeof parsed.id === 'string') {
        rows.push(parsed)
      }
    } catch {
      // skip broken line
    }
  }
  return rows.toReversed() // mới nhất đầu
}

/** 1 thay đổi MEMORY: readText → transform → replaceText precondition retry
 *  (current null → no-op: chưa seed thì không có gì để forget/undo/tidy).
 *  historyPath RIÊNG khỏi memoryPath — history row vào JSONL, không đè MEMORY. */
export async function rewriteMemory(
  fs: BotHomeFs,
  memoryPath: string,
  historyPath: string,
  kind: SeatHistoryKind,
  rowId: string,
  transform: (current: string) => { next: string; change: BotMemoryChange } | null
): Promise<void> {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const current = await fs.readText(memoryPath)
    if (current === null) {
      return
    }
    const t = transform(current)
    if (!t || t.next === current) {
      return // no-op (fact không còn / change rỗng)
    }
    if (await fs.replaceText(memoryPath, current, t.next)) {
      await noteHistory(historyPath, t.change, kind, rowId)
      return
    }
  }
  throw new Error('MEMORY.md kept changing; try again.')
}

/** Tidy batch: 20 dòng cũ nhất (facts newest-first → slice(-20)). */
export function forgetOldestBatch(
  current: string
): { next: string; change: BotMemoryChange } | null {
  const facts = parseBotMemoryFacts(current)
  const oldest = facts.slice(-MEMORY_TIDY_BATCH)
  if (oldest.length === 0) {
    return null
  }
  const rawLines = current.split(/\r?\n/)
  const removed = oldest.map((fact) => ({ line: rawLines[fact.line], after: null }))
  const next = applyBotMemoryChange(current, { added: [], removed })
  return { next, change: botMemoryChange(current, next) }
}

/** Fact lines (raw, theo thứ tự file) cho Member Card view. */
export function factsOf(memory: string): string[] {
  const rawLines = memory.split(/\r?\n/)
  return parseBotMemoryFacts(memory).map((fact) => rawLines[fact.line])
}
