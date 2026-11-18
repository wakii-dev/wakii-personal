import { ipcRenderer } from 'electron'
import type { PreloadApi } from '../api-types'

export const teamChatApi = {
  status: () => ipcRenderer.invoke('teamChat:status'),
  send: (args) => ipcRenderer.invoke('teamChat:send', args),
  getTail: () => ipcRenderer.invoke('teamChat:getTail'),
  getRooms: () => ipcRenderer.invoke('teamChat:getRooms'),
  getProjects: () => ipcRenderer.invoke('teamChat:getProjects'),
  roomCmd: (args) => ipcRenderer.invoke('teamChat:roomCmd', args),
  getRoomStatus: (args) => ipcRenderer.invoke('teamChat:getRoomStatus', args),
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
  onTailChanged: (callback) => {
    const listener = (): void => callback()
    ipcRenderer.on('teamChat:tail', listener)
    return () => ipcRenderer.removeListener('teamChat:tail', listener)
  }
} satisfies PreloadApi['teamChat']
