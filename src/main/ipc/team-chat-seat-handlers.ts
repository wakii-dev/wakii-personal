// Feature B SF-3 — 6 IPC seat cho Member Card (design 2026-11-21-design-feature-b.md
// mục 3): teamChat:seatHome.get | seatSoul.set | seatMemory.forget/undo/tidy +
// seatHistory.list. Mọi ghi QUA seat-memory-host (main process duy nhất, app
// claim room; app thứ 2 không claim → read-only, biên mục 4). Renderer không
// đụng file (panel sandbox no fs).
import { ipcMain } from 'electron'
import { createSeatMemoryHost } from '../team-chat/seat-memory-host'

type SeatArgs = { seatId?: unknown }

const seatIdOf = (rawArgs?: unknown): string | null => {
  const args = rawArgs as SeatArgs | undefined
  const seatId = typeof args?.seatId === 'string' ? args.seatId.trim() : ''
  return seatId || null
}

export function registerTeamChatSeatHandlers(options: { claimed: () => boolean }): void {
  const host = createSeatMemoryHost({ claimed: options.claimed })
  const claimed = options.claimed

  type WriteResult = { ok: boolean; reason?: string }
  // Ghi: claim gate Ở HANDLER (host.tidyNow unclaimed là no-op im — handler vẫn
  // phải trả ok:false not_claimed cho Member Card app thứ 2).
  const write = (fn: () => Promise<unknown>): Promise<WriteResult> => {
    if (!claimed()) {
      return Promise.resolve({ ok: false, reason: 'not_claimed' })
    }
    return fn().then(
      () => ({ ok: true }),
      (error: unknown) => ({ ok: false, reason: (error as Error)?.message || 'error' })
    )
  }

  for (const channel of [
    'teamChat:seatHome.get',
    'teamChat:seatSoul.set',
    'teamChat:seatMemory.forget',
    'teamChat:seatMemory.undo',
    'teamChat:seatMemory.tidy',
    'teamChat:seatHistory.list'
  ]) {
    ipcMain.removeHandler(channel)
  }

  ipcMain.handle('teamChat:seatHome.get', (_event, rawArgs?: unknown) => {
    const seatId = seatIdOf(rawArgs)
    return seatId ? host.getSeatHome(seatId) : Promise.resolve(null)
  })
  ipcMain.handle('teamChat:seatSoul.set', (_event, rawArgs?: unknown): Promise<WriteResult> => {
    const args = rawArgs as SeatArgs & { text?: unknown }
    const seatId = seatIdOf(rawArgs)
    if (!seatId || typeof args?.text !== 'string' || !args.text.trim()) {
      return Promise.resolve({ ok: false, reason: 'seatId and text are required' })
    }
    return write(() => host.setSeatSoul(seatId, args.text as string))
  })
  ipcMain.handle(
    'teamChat:seatMemory.forget',
    (_event, rawArgs?: unknown): Promise<WriteResult> => {
      const args = rawArgs as SeatArgs & { fact?: unknown }
      const seatId = seatIdOf(rawArgs)
      if (!seatId || typeof args?.fact !== 'string' || !args.fact.trim()) {
        return Promise.resolve({ ok: false, reason: 'seatId and fact are required' })
      }
      return write(() => host.forgetFact(seatId, args.fact as string))
    }
  )
  ipcMain.handle('teamChat:seatMemory.undo', (_event, rawArgs?: unknown): Promise<WriteResult> => {
    const args = rawArgs as SeatArgs & { rowId?: unknown }
    const seatId = seatIdOf(rawArgs)
    if (!seatId || typeof args?.rowId !== 'string' || !args.rowId.trim()) {
      return Promise.resolve({ ok: false, reason: 'seatId and rowId are required' })
    }
    return write(() => host.undoRow(seatId, args.rowId as string))
  })
  ipcMain.handle('teamChat:seatMemory.tidy', (_event, rawArgs?: unknown): Promise<WriteResult> => {
    const seatId = seatIdOf(rawArgs)
    if (!seatId) {
      return Promise.resolve({ ok: false, reason: 'seatId is required' })
    }
    return write(() => host.tidyNow(seatId))
  })
  ipcMain.handle('teamChat:seatHistory.list', (_event, rawArgs?: unknown) => {
    const seatId = seatIdOf(rawArgs)
    return seatId ? host.listHistory(seatId) : Promise.resolve([])
  })
}
