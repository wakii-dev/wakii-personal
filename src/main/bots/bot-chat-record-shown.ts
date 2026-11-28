import type { AgentSessionConversationView } from '../../shared/agent-session/lifecycle/leases/agent-session-conversation-view'

/** What of a record its chat row shows; a commit that leaves this as it was (a lease renewal, say)
 *  changes no chat. */
export function botChatRecordShown(record: AgentSessionConversationView): string {
  return JSON.stringify([
    record.location.workspaceId,
    record.conversationName ?? null,
    record.conversationNameSource ?? null,
    record.conversationCommand ?? null,
    record.lastTurn ?? null,
    record.provider,
    record.providerHandleChain.length > 0,
    // An unturned chat lists by when its record last changed.
    record.lastTurn ? null : record.updatedAt
  ])
}
