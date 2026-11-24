// Agents settings API types (lane exec-agents-mgmt) — mirror agent-skill-api.
import type {
  AgentCreateResult,
  AgentDefinition,
  AgentDeleteResult,
  AgentListResult,
  AgentReadResult,
  AgentUpdateResult
} from '../../../shared/agents/agent-definition-contract'

export type AgentsApi = {
  list: (input?: { homeDirectory?: string; kitRoot?: string }) => Promise<AgentListResult>
  createHomeAgent: (input: {
    name: string
    description: string
    content: string
  }) => Promise<AgentCreateResult>
  readHomeAgent: (input: { name: string }) => Promise<AgentReadResult>
  updateHomeAgent: (input: {
    name: string
    description: string
    content: string
  }) => Promise<AgentUpdateResult>
  deleteHomeAgent: (input: { name: string }) => Promise<AgentDeleteResult>
}

export type { AgentDefinition }
