import { ipcRenderer } from 'electron'
import type { PreloadApi } from '../api-types'

export const teamChatApi = {
  status: () => ipcRenderer.invoke('teamChat:status'),
  send: (args) => ipcRenderer.invoke('teamChat:send', args),
  pollNow: () => ipcRenderer.invoke('teamChat:pollNow'),
  getTail: () => ipcRenderer.invoke('teamChat:getTail'),
  getRooms: () => ipcRenderer.invoke('teamChat:getRooms'),
  onTailChanged: (callback) => {
    const listener = (): void => callback()
    ipcRenderer.on('teamChat:tail', listener)
    return () => ipcRenderer.removeListener('teamChat:tail', listener)
  }
} satisfies PreloadApi['teamChat']
