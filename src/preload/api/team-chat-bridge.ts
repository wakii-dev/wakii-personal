import { ipcRenderer } from 'electron'
import type { PreloadApi } from '../api-types'

export const teamChatApi = {
  status: () => ipcRenderer.invoke('teamChat:status'),
  send: (args) => ipcRenderer.invoke('teamChat:send', args),
  getTail: () => ipcRenderer.invoke('teamChat:getTail'),
  getRooms: () => ipcRenderer.invoke('teamChat:getRooms'),
  getProjects: () => ipcRenderer.invoke('teamChat:getProjects'),
  createRoom: (args) => ipcRenderer.invoke('teamChat:createRoom', args),
  listRoomsByWorktree: (args) => ipcRenderer.invoke('teamChat:listRoomsByWorktree', args),
  listRoomsByGroup: (args) => ipcRenderer.invoke('teamChat:listRoomsByGroup', args),
  // Item 6 — room live snapshot (ghế + vấn đề + events) cho strip đầu room.
  getRoomLive: (args) => ipcRenderer.invoke('teamChat:getRoomLive', args),
  pageReq: (args) => ipcRenderer.invoke('teamChat:pageReq', args),
  getPageRes: (args) => ipcRenderer.invoke('teamChat:getPageRes', args),
  pollNow: (args) => ipcRenderer.invoke('teamChat:pollNow', args),
  // Task 6 — gate card: duyệt [PLAN] inline qua portal session.
  gateStatus: (gateId) => ipcRenderer.invoke('teamChat:gateStatus', gateId),
  gateResolve: (gateId, resolution) =>
    ipcRenderer.invoke('teamChat:gateResolve', gateId, resolution),
  onTailChanged: (callback) => {
    const listener = (): void => callback()
    ipcRenderer.on('teamChat:tail', listener)
    return () => ipcRenderer.removeListener('teamChat:tail', listener)
  }
} satisfies PreloadApi['teamChat']
