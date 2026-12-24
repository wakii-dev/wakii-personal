// Gate status đọc team-chat.db; resolve relay qua portal (mutation duy nhất của panel).
import { ipcMain } from 'electron'
import { withTeamDbVal } from './lib/team-db.mjs'
import { portalResolveGate } from './portal-session'

export function registerTeamChatGateBridge(): void {
  ipcMain.removeHandler('teamChat:gateStatus')
  ipcMain.removeHandler('teamChat:gateResolve')
  ipcMain.handle('teamChat:gateStatus', (_e, gateId: string) => {
    const row = withTeamDbVal(
      (db) =>
        db
          .prepare("SELECT status FROM gates WHERE id=? AND kind='plan' LIMIT 1")
          .get(String(gateId)) as { status: string } | undefined,
      undefined
    )
    return { status: row?.status ?? 'unknown' }
  })
  ipcMain.handle('teamChat:gateResolve', async (_e, gateId: string, resolution: string) => {
    if (resolution !== 'Duyệt' && resolution !== 'Từ chối') {
      return { ok: false }
    }
    return portalResolveGate(String(gateId), resolution)
  })
}
