import { ipcRenderer } from 'electron'
import type { PreloadApi } from '../api-types'

export const teamChatApi = {
  status: () => ipcRenderer.invoke('teamChat:status'),
  send: (args) => ipcRenderer.invoke('teamChat:send', args),
  pollNow: (args) => ipcRenderer.invoke('teamChat:pollNow', args),
  getAutonomySettings: (args) => ipcRenderer.invoke('teamChat:getAutonomySettings', args),
  setAutonomySettings: (args) => ipcRenderer.invoke('teamChat:setAutonomySettings', args),
  getTickets: (args) => ipcRenderer.invoke('teamChat:getTickets', args),
  getProviders: () => ipcRenderer.invoke('teamChat:getProviders'),
  onTailChanged: (callback) => {
    const listener = (): void => callback()
    ipcRenderer.on('teamChat:tail', listener)
    return () => ipcRenderer.removeListener('teamChat:tail', listener)
  }
} satisfies PreloadApi['teamChat']
