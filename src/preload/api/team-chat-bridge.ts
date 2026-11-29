import { ipcRenderer } from 'electron'
import type { PreloadApi } from '../api-types'

export const teamChatApi = {
  status: () => ipcRenderer.invoke('teamChat:status'),
  send: (args) => ipcRenderer.invoke('teamChat:send', args),
  getTail: () => ipcRenderer.invoke('teamChat:getTail'),
  getRooms: () => ipcRenderer.invoke('teamChat:getRooms'),
  getProjects: () => ipcRenderer.invoke('teamChat:getProjects'),
  roomCmd: (args) => ipcRenderer.invoke('teamChat:roomCmd', args),
  createRoom: (args) => ipcRenderer.invoke('teamChat:createRoom', args),
  listRoomsByWorktree: (args) => ipcRenderer.invoke('teamChat:listRoomsByWorktree', args),
  listRoomsByGroup: (args) => ipcRenderer.invoke('teamChat:listRoomsByGroup', args),
  getRoomStatus: (args) => ipcRenderer.invoke('teamChat:getRoomStatus', args),
  getWorkerProfile: (args) => ipcRenderer.invoke('teamChat:getWorkerProfile', args),
  // Item 6 — room live snapshot (ghế + vấn đề + events) cho strip đầu room.
  getRoomLive: (args) => ipcRenderer.invoke('teamChat:getRoomLive', args),
  pageReq: (args) => ipcRenderer.invoke('teamChat:pageReq', args),
  getPageRes: (args) => ipcRenderer.invoke('teamChat:getPageRes', args),
  searchReq: (args) => ipcRenderer.invoke('teamChat:searchReq', args),
  getSearchRes: (args) => ipcRenderer.invoke('teamChat:getSearchRes', args),
  pollNow: (args) => ipcRenderer.invoke('teamChat:pollNow', args),
  getAutonomySettings: (args) => ipcRenderer.invoke('teamChat:getAutonomySettings', args),
  setAutonomySettings: (args) => ipcRenderer.invoke('teamChat:setAutonomySettings', args),
  getTickets: (args) => ipcRenderer.invoke('teamChat:getTickets', args),
  getProviders: () => ipcRenderer.invoke('teamChat:getProviders'),
  getLinearCatalog: () => ipcRenderer.invoke('teamChat:getLinearCatalog'),
  getAppSettings: () => ipcRenderer.invoke('teamChat:getAppSettings'),
  setAppSettings: (patch) => ipcRenderer.invoke('teamChat:setAppSettings', patch),
  captainCmd: (args) => ipcRenderer.invoke('teamChat:captainCmd', args),
  // Feature B SF-3 — seat SOUL/MEMORY cho Member Card (6 IPC).
  seatHome: {
    get: (args) => ipcRenderer.invoke('teamChat:seatHome.get', args)
  },
  seatSoul: {
    set: (args) => ipcRenderer.invoke('teamChat:seatSoul.set', args)
  },
  seatMemory: {
    forget: (args) => ipcRenderer.invoke('teamChat:seatMemory.forget', args),
    undo: (args) => ipcRenderer.invoke('teamChat:seatMemory.undo', args),
    tidy: (args) => ipcRenderer.invoke('teamChat:seatMemory.tidy', args)
  },
  seatHistory: {
    list: (args) => ipcRenderer.invoke('teamChat:seatHistory.list', args)
  },
  onTailChanged: (callback) => {
    const listener = (): void => callback()
    ipcRenderer.on('teamChat:tail', listener)
    return () => ipcRenderer.removeListener('teamChat:tail', listener)
  }
} satisfies PreloadApi['teamChat']
