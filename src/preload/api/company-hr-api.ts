import { ipcRenderer } from 'electron'

/** Company HR (task_33da03e5dc3f) — roster nhân sự công ty + skill catalog
 *  (Manage Skill). Handlers main ở src/main/ipc/company-hr.ts. */
export type CompanyHrMember = {
  id: string
  name: string
  role: string
  skillIds: string[]
  groupId: string | null
}

export type CompanyHrSkill = { name: string; enabled: boolean; source: 'bundled' | 'installed' }

export type CompanyHrResult = { ok: true } | { ok: false; error: string }

export type CompanyHrApi = {
  rosterList: () => Promise<{ ok: true; members: CompanyHrMember[] } | { ok: false; error: string }>
  rosterUpsert: (member: CompanyHrMember) => Promise<CompanyHrResult>
  rosterAssign: (args: { id: string; groupId: string | null }) => Promise<CompanyHrResult>
  rosterRemove: (args: { id: string }) => Promise<CompanyHrResult>
  skillList: () => Promise<{ ok: true; skills: CompanyHrSkill[] }>
  skillSet: (args: Pick<CompanyHrSkill, 'name' | 'enabled' | 'source'>) => Promise<CompanyHrResult>
  hireBots: () => Promise<
    ({ ok: true; created: string[]; adopted: string[] } & CompanyHrResult) | CompanyHrResult
  >
}

export const companyHrApi: CompanyHrApi = {
  rosterList: () => ipcRenderer.invoke('company:roster.list'),
  rosterUpsert: (member) => ipcRenderer.invoke('company:roster.upsert', member),
  rosterAssign: (args) => ipcRenderer.invoke('company:roster.assign', args),
  rosterRemove: (args) => ipcRenderer.invoke('company:roster.remove', args),
  skillList: () => ipcRenderer.invoke('company:skill.list'),
  skillSet: (args) => ipcRenderer.invoke('company:skill.set', args),
  hireBots: () => ipcRenderer.invoke('company:hireBots')
}
