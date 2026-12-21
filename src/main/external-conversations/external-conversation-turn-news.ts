import type { AgentStatusIpcPayload } from '../../shared/agent-status/contracts/agent-status-ipc-payload'
import type {
  ConnectorPrompt,
  ConnectorTurnOrigin
} from '../../shared/connectors/connector-cloud-contract'
import type { ConnectorWorkLink } from '../../shared/connector-work-link-contract'
import type { ExternalConversationLink } from '../../shared/connectors/external-conversation-link'
import { isQuietBotResult } from '../../shared/bot-quiet-result'
import { chatPaneKey, type ChatNews } from './external-conversation-chat'
import { promptRaisedBy } from './external-conversation-prompt-audience'
import type { PromptTurns } from './external-conversation-prompt-turns'
import { connectorFailure } from './external-conversation-failure'
import type { LinkedConversation } from './external-conversation-links'
import { conversationPane } from './external-conversation-types'
import { isConversationReport } from './external-conversation-turn-opener'
import type { ToldWorkLinks } from './external-conversation-told-work-links'
import type { ConversationWorkers, ConversationWorkersDeps } from './external-conversation-workers'
import {
  endAdoptedTurn,
  endMirroredTurn,
  endRepliedTurn,
  readOnce,
  type ChatTurnEnd,
  type ChatTurnReplies,
  type SlackMirrorTurn
} from './external-conversation-turn-ends'
import { chatTurnFor } from './external-conversation-turn-state'
import type { TurnDates } from './external-conversation-turn-dates'
import type { LeaveLines } from './external-conversation-leave-lines'
import { turnLeave } from './external-conversation-thread-leaves'
import type { AgentJournalRenderItem } from '../../shared/agent-session/journal/agent-session-journal-types'
import type { PendingPrompt } from '../../shared/agent-status/contracts/agent-pending-prompt'

export type ChatTurnsDeps = ConversationWorkersDeps &
  ChatTurnReplies & {
    readHookRow: (paneKey: string) => AgentStatusIpcPayload | null
    pendingPrompt: (link: ExternalConversationLink) => PendingPrompt | null
    /** Read once per ended turn. */
    chatTurnOrigin: (sessionId: string, turnAt: number | null) => ConnectorTurnOrigin
    /** Whether a delivery was sent to the chat and its turn hasn't ended. */
    chatTurnDelivered: (sessionId: string) => boolean
    /** The delivery a chat turn that began at `turnAt` answers; taken once. */
    chatTurnDelivery: (sessionId: string, turnAt: number) => string | undefined
    /** Whether a delivery the chat took waits for a turn to name it. */
    chatTurnWaiting: (sessionId: string) => boolean
    /** Whether reports from workers its conversation's turns started opened the chat's running turn. */
    runningTurnReported: (sessionId: string) => boolean
    /** Read once per ended turn of a bot conversation. */
    workLinks: (link: ExternalConversationLink) => Promise<ConnectorWorkLink[]>
    /** The ended Orca-typed turn's owner posts to its Slack thread (taken once), else null. */
    mirrorTurn?: (sessionId: string) => SlackMirrorTurn | null
    /** Whom a chat's conversation acts for, as Orca recorded it (ConnectorActsFor). */
    actsForOf?: (sessionId: string) => string | undefined
    /** Whether the cloud routes or masks a prompt by who raised it (prompts.audience). Without
     *  it a prompt of a turn its conversation didn't ask for goes nowhere, as before. */
    promptsAudience: () => boolean
    /** The message that opened the chat's running turn; null when none runs. Read once per shown
     *  prompt, and per watch for a link that kept an adopted turn. */
    turnOpener: (sessionId: string) => AgentJournalRenderItem | null
    /** Keeps (or, with undefined, clears) the adopted turn's opener on the link. */
    turnStartedAt?: (sessionId: string) => number | null
    /** Leave-line posting wired for this host; absent: thread leaves confirm nowhere. */
    leaveLines?: Pick<LeaveLines, 'owed' | 'post' | 'ending' | 'afterTurnEnd'>
    keepAdoptedTurn: (
      linked: LinkedConversation,
      opener: ExternalConversationLink['adoptedTurn']
    ) => void
    /** A chat's turn ended, heard or not. */
    turnEnded?: (paneKey: string) => void
  }

export type ChatTurnsNewsHost = {
  getGeneration: () => number
  startedAt: Map<string, number>
  told: Set<string>
  dates: TurnDates
  prompts: PromptTurns
  toldLinks: ToldWorkLinks
  workers: ConversationWorkers
  deps: ChatTurnsDeps
  turnOf: (paneKey: string) => number | null
  shownPrompt: (linked: LinkedConversation, tellStart: boolean) => ConnectorPrompt | null
}

/** The conversation hears a turn's end and tells the thread, its replies and its leave. */
export function chatTurnsNews(host: ChatTurnsNewsHost, news: ChatNews): void {
  const generation = host.getGeneration()
  const paneKey = chatPaneKey(news.sessionId)
  if (news.kind === 'closed') {
    // Closed mid-turn, the turn ends with no completion: its delivery owns no later turn.
    host.deps.chatTurnOrigin(news.sessionId, host.startedAt.get(paneKey) ?? null)
    host.startedAt.delete(paneKey)
    host.told.delete(paneKey)
    return
  }
  // Whether the end heard left a newer open turn running, its end still owed.
  let keptOpen = false
  if (news.kind !== 'prompt') {
    host.deps.turnEnded?.(paneKey)
    const endStatus = host.dates.endedTurn(paneKey)
    if (endStatus === 'phantom') {
      // The end heard before was this open turn's predecessor's; this one repeats it. The turn
      // keeps running: its row tells it again.
      return
    }
    keptOpen = endStatus === 'replaced'
  }
  const linked = host.deps.linkedFor(paneKey)
  const mirrored = news.kind === 'turn-ended' ? host.deps.mirrorTurn?.(news.sessionId) : null
  if (!linked) {
    // Unlinked mid-turn, its end still closes the turn, so a relinked chat's next turn names its delivery.
    if (news.kind !== 'prompt') {
      host.deps.chatTurnOrigin(news.sessionId, host.startedAt.get(paneKey) ?? null)
      host.startedAt.delete(paneKey)
    }
    return
  }
  const at = conversationPane(linked.link, linked.workspace.worktreeId)
  const shared = linked.link.bot?.kind === 'bot-chat'
  if (news.kind === 'prompt') {
    const prompt = host.shownPrompt(linked, true)
    if (prompt) {
      host.deps.emit({ kind: 'prompt', ...at, prompt })
    }
    return
  }
  // The turn's identity is fixed now; its message is read from the journal after.
  // Read in the same tick as its end's turn id, so both name one turn. An end heard of a turn a
  // newer one replaced names the replaced turn; the newer one keeps running.
  const endTurnId = keptOpen
    ? (host.dates.endedStart(paneKey) ?? host.turnOf(paneKey))
    : host.turnOf(paneKey)
  const origin = host.deps.chatTurnOrigin(news.sessionId, endTurnId)
  const ended = {
    kind: 'turn-ended' as const,
    ...at,
    turnId: endTurnId,
    stopReason: news.outcome,
    at: news.at,
    ...chatTurnFor(origin, host.deps.actsForOf?.(news.sessionId))
  }
  if (!keptOpen) {
    host.startedAt.delete(paneKey)
  }
  const heard = keptOpen || host.told.delete(paneKey) || origin === 'delivery'
  const adopted = keptOpen ? false : host.prompts.adopted.delete(paneKey)
  if (linked.link.adoptedTurn && !keptOpen) {
    host.deps.keepAdoptedTurn(linked, undefined)
  }
  const actsFor = host.deps.actsForOf?.(news.sessionId)
  const end: ChatTurnEnd = {
    ended,
    news,
    agent: linked.link.agent,
    emit: host.deps.emit,
    turnFor: (turn) => chatTurnFor(origin, actsFor)(turn),
    leave: turnLeave(
      linked.link,
      endTurnId,
      host.deps.leaveLines,
      () => generation === host.getGeneration()
    ),
    workersChecked: () => host.workers.check(paneKey, 'turn-ended'),
    current: () => generation === host.getGeneration()
  }
  // A synced Orca-typed turn the thread didn't hear posts its reply too.
  if (mirrored && !heard) {
    return endMirroredTurn(end, mirrored, linked.link)
  }
  // Someone in the thread spoke during it: the thread mirrors the chat, so it gets the answer
  // whatever opened the turn.
  if (adopted && !heard) {
    return endAdoptedTurn(end, host.deps.promptsAudience)
  }
  // A turn begun in Orca never reached the conversation, so its end doesn't either.
  if (shared && !heard) {
    return
  }
  // A bot's quiet message is not posted: it said there is nothing to tell.
  const quiet = (message: string) => Boolean(linked.link.bot) && isQuietBotResult(message)
  void news.readTurn().then(async (turn) => {
    const { lastAssistantMessage: message, failure } = turn
    const links = readOnce(() => host.toldLinks.next(paneKey, linked.link))
    if (await endRepliedTurn(end, turn, linked.link, links, host.deps.replyFill?.())) {
      return
    }
    // Mail finishing what its conversation asked (its workers' reports, another bot's answer to its
    // request) woke the chat, so the answer goes back there; other mail is answered in Orca.
    const opener = turn.opener ?? turn.latestOpener
    const reported =
      origin === 'local' && !shared && Boolean(opener && isConversationReport(opener.body))
    if (!heard && !reported) {
      // No one in the thread asked: a bot's turn Orca raised tells how it went, never what it said.
      if (linked.link.bot && promptRaisedBy(linked.link, turn.opener ?? null) === 'orca') {
        const read = { ...end, news: { ...news, readTurn: async () => turn } }
        endAdoptedTurn(read, host.deps.promptsAudience)
      }
      return
    }
    const [workLinks] = await Promise.all([links(), host.workers.check(paneKey, 'turn-ended')])
    if (generation !== host.getGeneration()) {
      return
    }
    // Owner words steered in and posted to the thread go before the answer.
    ;(mirrored ? mirrored.release : host.deps.emit)({
      ...ended,
      origin: reported ? 'delivery' : origin,
      ...(message && !quiet(message) ? { lastAssistantMessage: message } : {}),
      ...(news.outcome === 'failure'
        ? { failure: connectorFailure(failure, linked.link.agent) }
        : {}),
      ...(workLinks.length > 0 ? { links: workLinks } : {})
    })
    // The leave made in this turn is confirmed only after its answer reaches the thread.
    end.leave.settle('end')
  })
}
