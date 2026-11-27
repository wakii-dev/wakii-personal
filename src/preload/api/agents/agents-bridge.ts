import { ipcRenderer } from 'electron'
import type { AgentsApi } from './agents-api'

export const agentsApi: AgentsApi = {
  list: (input) => ipcRenderer.invoke('agents:list', input),
  createHomeAgent: (input) => ipcRenderer.invoke('agents:createHomeAgent', input),
  readHomeAgent: (input) => ipcRenderer.invoke('agents:readHomeAgent', input),
  updateHomeAgent: (input) => ipcRenderer.invoke('agents:updateHomeAgent', input),
  deleteHomeAgent: (input) => ipcRenderer.invoke('agents:deleteHomeAgent', input)
}
