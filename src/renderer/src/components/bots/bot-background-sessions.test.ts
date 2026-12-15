import { describe, expect, it } from 'vitest'
import type { AgentSessionStatusSummary } from '../../../../shared/agent-session/agent-session-wire'
import type { Bot } from '../../../../shared/bot-types'
import { structuredAgentSessionTabId } from '../../../../shared/agent-session/view/structured-agent-session-projection'
import type { Tab } from '../../../../shared/workspace-layout/tab-groups/tab-types'
import { botSessionStandIn, projectBotSessions } from './bot-background-session-stand-in'

// oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: only folderWorkspaceId is read.
const bots = [{ folderWorkspaceId: 'fw-1' } as Bot]

function hostSessions(
  ...entries: [sessionId: string, workspaceId: string][]
): Map<string, AgentSessionStatusSummary> {
  return new Map(
    entries.map(([sessionId, workspaceId]) => [
      sessionId,
      // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the model reads only sessionId, workspaceId and agent.
      { sessionId, workspaceId, agent: 'claude' } as AgentSessionStatusSummary
    ])
  )
}

describe('botBackgroundSessionTabs', () => {
  it("stands in for a bot session's tab while it has none", () => {
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: only entityId is read.
    const openTab = { entityId: 'opened' } as Tab
    const standIn = botSessionStandIn(bots, [], { 'folder:fw-1': [openTab] })
    const sessions = projectBotSessions(
      hostSessions(['thread', 'folder:fw-1'], ['opened', 'folder:fw-1'], ['other', 'folder:fw-2']),
      standIn
    )

    expect(sessions).toEqual([
      expect.objectContaining({
        id: structuredAgentSessionTabId('thread'),
        entityId: 'thread',
        worktreeId: 'folder:fw-1',
        contentType: 'agent-session',
        agentSessionAgent: 'claude'
      })
    ])
  })
})
