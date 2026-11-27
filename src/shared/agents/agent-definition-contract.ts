// Contract cho quản lý Agent definitions trong Settings (lane exec-agents-mgmt) —
// dùng chung main (handlers) và preload (bridge typing). Mô hình tương tự lane
// Skills (skill-create-contract): list group theo name, CRUD trên home root.
export type AgentDefinition = {
  /** Frontmatter name, else the file stem. Unique per row — list groups by it. */
  name: string
  description: string
  /** Subfolder group the file sits in (e.g. `ba`), null at the root. */
  group: string | null
  source: 'home' | 'bundled'
  path: string
  /** Body after the frontmatter — powers client-side full-text search. */
  content: string
}

export type AgentListResult = { ok: true; agents: AgentDefinition[] } | { ok: false; error: string }

export type AgentReadResult = { ok: true; markdown: string } | { ok: false; error: string }

export type AgentCreateResult = { ok: true; path: string } | { ok: false; error: string }

export type AgentUpdateResult = { ok: true; previous: number } | { ok: false; error: string }

export type AgentDeleteResult = { ok: true } | { ok: false; error: string }

export type AgentCreateInput = { name: string; description: string; content: string }
export type AgentUpdateInput = { name: string; description: string; content: string }
export type AgentNameInput = { name: string }

export const AGENT_NAME_PATTERN = /^[a-z0-9][a-z0-9-]{0,63}$/
