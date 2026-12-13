import { describe, expect, it } from 'vitest'
import type { AgentJournalItemBody } from './agent-session/journal/agent-session-journal-types'
import { projectAutomationRunNotStartedItem } from './structured-automation-saved-projection'

const HOST_SENTENCE = 'Your Hermes CLI on this computer is 0.20.5. Chats need 0.23.0 or newer.'

function card(refusal: unknown) {
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: a saved body as storage hands it back: a partial automation and a raw refusal.
  const body = {
    kind: 'automation-run-not-started',
    run: {
      runId: 'run-1',
      automation: { id: 'auto-1', name: 'Nightly triage' },
      trigger: 'scheduled',
      instructionsLength: 9
    },
    actsFor: [],
    error: HOST_SENTENCE,
    refusal,
    text: 'Say hello',
    at: 1
  } as unknown as AgentJournalItemBody
  return projectAutomationRunNotStartedItem({
    itemId: 'item-1',
    revision: 1,
    body,
    sequence: 1,
    observedAt: 1
  })?.automationRunNotStarted
}

describe('projectAutomationRunNotStartedItem', () => {
  it('keeps a refusal whose cause this build can word', () => {
    const refusal = {
      code: 'structured_agent_session_unsupported',
      details: {
        reason: 'hostUnsupported',
        agentInstallation: { agent: 'hermes', installedVersion: '0.20.5', minimumVersion: '0.23.0' }
      }
    }
    expect(card(refusal)?.refusal).toEqual(refusal)
  })

  it("leaves a newer host's reason to its own sentence", () => {
    // A reason this build does not know reads as none, which would only say the agent couldn't start.
    const shown = card({
      code: 'agent_session_operation_invalid',
      details: { reason: 'aReasonFromANewerHost' }
    })
    expect(shown?.refusal).toBeUndefined()
    expect(shown?.error).toBe(HOST_SENTENCE)
  })
})

describe('projectWorkflowRunItem', () => {
  it('dựng message system mang workflowRun; là Orca card và giữ nguyên dòng chat bot', async () => {
    const { projectStructuredOrcaCardItem } =
      await import('./structured-automation-saved-projection')
    const { isNativeChatOrcaCard } = await import('./native-chat/native-chat-orca-card')
    const { nativeChatBotChatRowKind } =
      await import('./native-chat/transcript/bot-chat/native-chat-bot-chat-rows')
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: journal render item shape as storage hands it back.
    const item = {
      itemId: 'item-1',
      revision: 1,
      body: {
        kind: 'workflow-run',
        runId: 'run-a',
        room: 'wakii-hq',
        recipeId: 'development-quick-fix',
        recipeName: 'Development Quick Fix',
        task: 'Đếm file test',
        startedAt: 100
      },
      sequence: 1,
      observedAt: 1
    } as unknown as Parameters<typeof projectStructuredOrcaCardItem>[0]
    const message = projectStructuredOrcaCardItem(item)
    expect(message?.workflowRun).toMatchObject({ runId: 'run-a', room: 'wakii-hq' })
    expect(message?.role).toBe('system')
    expect(isNativeChatOrcaCard(message!)).toBe(true)
    expect(nativeChatBotChatRowKind(message!)).toBe('kept')
  })
})
