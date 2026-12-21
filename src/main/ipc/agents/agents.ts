// Agents settings IPC (lane exec-agents-mgmt) — mirror skills.ts: trusted
// renderer only, main-window handlers, channel names `agents:*`.
import type {
  AgentCreateResult,
  AgentDeleteResult,
  AgentListResult,
  AgentReadResult,
  AgentUpdateResult
} from '../../../shared/agents/agent-definition-contract'
import { handleMainWindowSkillIpc } from '../skills/skill-ipc-main-window'
import {
  createHomeAgent,
  deleteHomeAgent,
  listAgentDefinitions,
  readHomeAgent,
  updateHomeAgent
} from './agent-definitions'

export function registerAgentsHandlers(): void {
  handleMainWindowSkillIpc('agents:list', async (): Promise<AgentListResult> =>
    // Paths are main's decision: homedir + installed-kit sidecar, never renderer-supplied.
    listAgentDefinitions()
  )
  handleMainWindowSkillIpc(
    'agents:createHomeAgent',
    async (
      _event,
      input: { name?: unknown; description?: unknown; content?: unknown }
    ): Promise<AgentCreateResult> => createHomeAgent(input)
  )
  handleMainWindowSkillIpc(
    'agents:readHomeAgent',
    async (_event, input: { name?: unknown }): Promise<AgentReadResult> => readHomeAgent(input)
  )
  handleMainWindowSkillIpc(
    'agents:updateHomeAgent',
    async (
      _event,
      input: { name?: unknown; description?: unknown; content?: unknown }
    ): Promise<AgentUpdateResult> => updateHomeAgent(input)
  )
  handleMainWindowSkillIpc(
    'agents:deleteHomeAgent',
    async (_event, input: { name?: unknown }): Promise<AgentDeleteResult> => deleteHomeAgent(input)
  )
}
