import type { AgentStatusState } from '../../shared/agent-status/contracts/agent-status-types'
import type { ConnectorPrompt } from '../../shared/connectors/connector-cloud-contract'
import type { ExternalConversationLink } from '../../shared/connectors/external-conversation-link'
import { PromptTurns } from './external-conversation-prompt-turns'
import type { LinkedConversation } from './external-conversation-links'
import { conversationPane } from './external-conversation-types'
import { ToldWorkLinks } from './external-conversation-told-work-links'
import { ConversationWorkers } from './external-conversation-workers'

import { conversationOwnsTurn, leadOf } from './external-conversation-turn-state'
import { TurnDates } from './external-conversation-turn-dates'
import type { ChatNews } from './external-conversation-chat'
import { chatTurnsNews, type ChatTurnsDeps } from './external-conversation-turn-news'
export { conversationOwnsTurn, leadOf }
export { conversationWorking } from './external-conversation-turn-state'

/**
 * Chats' turn events: starts from the lead's state on the status row; prompts and ends from the host's
 * feed. A turn's end follows its workers' state, so it never reads done while they run.
 */
export class ChatTurns {
  private generation = 0
  /** Each chat turn's row dates (start and re-dates), read by the watch's snapshot and by ends. */
  readonly dates = new TurnDates()
  // A chat turn's id is the start this told; the host's feed names none.
  private readonly startedAt = new Map<string, number>()
  private readonly leadState = new Map<string, AgentStatusState>()
  // Chats whose current turn the conversation was told of.
  private readonly told = new Set<string>()
  private readonly toldLinks: ToldWorkLinks
  private readonly prompts: PromptTurns
  readonly workers: ConversationWorkers

  constructor(private readonly deps: ChatTurnsDeps) {
    this.workers = new ConversationWorkers(deps)
    this.toldLinks = new ToldWorkLinks(deps.workLinks)
    this.prompts = new PromptTurns({
      ...deps,
      turnOf: (paneKey) => this.turnOf(paneKey),
      hears: (link) => this.hears(link),
      remember: (paneKey, at) => {
        this.startedAt.set(paneKey, at)
        const row = deps.readHookRow(paneKey)
        if (row) {
          this.leadState.set(paneKey, leadOf(row).state)
        }
      }
    })
  }

  /** The turn a chat is in: the one told, else (a watch begun mid-turn) its working lead's start. */
  turnOf(paneKey: string): number | null {
    const known = this.startedAt.get(paneKey)
    if (known !== undefined) {
      return known
    }
    const row = this.deps.readHookRow(paneKey)
    const lead = row?.structuredHost ? leadOf(row) : null
    return lead?.state === 'working'
      ? lead.stateStartedAt
      : (this.deps.turnStartedAt?.(this.deps.linkedFor(paneKey)?.link.sessionId ?? '') ?? null)
  }

  /** Whether the conversation hears of the chat's current turn: its start, prompts, end, snapshot. */
  hears(link: ExternalConversationLink): boolean {
    return this.prompts.adoptedTurn(link)
      ? this.deps.promptsAudience()
      : this.told.has(link.paneKey) || this.owns(link)
  }

  shownPrompt(linked: LinkedConversation, tellStart: boolean): ConnectorPrompt | null {
    return this.prompts.shownPrompt(linked, tellStart)
  }

  /** Why `hears` holds, for a snapshot's trace. */
  heardBy(link: ExternalConversationLink): 'told' | 'delivery' | 'report' | 'none' {
    if (this.told.has(link.paneKey)) {
      return 'told'
    }
    if (!this.owns(link)) {
      return 'none'
    }
    return this.deps.chatTurnDelivered(link.sessionId) ? 'delivery' : 'report'
  }

  private owns(link: ExternalConversationLink): boolean {
    return conversationOwnsTurn(link, {
      delivered: this.deps.chatTurnDelivered,
      reported: this.deps.runningTurnReported
    })
  }

  /** A watch's snapshot tells of a turn begun before it, which is that turn from then on. */
  adopt(paneKey: string): number | null {
    const at = this.turnOf(paneKey)
    // The row still dates the ended turn read again: nothing live is adopted.
    if (at !== null && this.dates.isEnded(paneKey, at)) {
      return null
    }
    if (at !== null) {
      const sessionId = this.deps.linkedFor(paneKey)?.link.sessionId ?? ''
      this.dates.started(paneKey, at, this.deps.turnOpener?.(sessionId)?.itemId ?? null)
      this.startedAt.set(paneKey, at)
      this.leadState.set(paneKey, 'working')
      // A turn adopted for its prompt stays adopted: its end tells no words.
      if (!this.prompts.adopted.has(paneKey)) {
        this.told.add(paneKey)
      }
    }
    return at
  }

  private tell(
    paneKey: string,
    linked: { link: ExternalConversationLink; workspace: { worktreeId: string } },
    at: number
  ): boolean {
    if (!this.owns(linked.link)) {
      return false
    }
    if (this.prompts.adopted.has(paneKey)) {
      return true
    }
    this.told.add(paneKey)
    const deliveryId = this.deps.chatTurnDelivery(linked.link.sessionId, at)
    this.deps.emit({
      kind: 'turn-started',
      ...conversationPane(linked.link, linked.workspace.worktreeId),
      at,
      ...(deliveryId ? { deliveryId } : {})
    })
    return true
  }

  /** The chat's running turn, once its conversation was told it started; null for any other. */
  toldTurn(paneKey: string): number | null {
    return this.told.has(paneKey) ? (this.startedAt.get(paneKey) ?? null) : null
  }

  /** A turn starts when the lead starts working, except on resuming from an answered prompt. */
  observe(paneKey: string): void {
    const row = this.deps.readHookRow(paneKey)
    const linked = row?.structuredHost ? this.deps.linkedFor(paneKey) : null
    if (!row || !linked) {
      return
    }
    const lead = leadOf(row)
    const previous = this.leadState.get(paneKey)
    this.leadState.set(paneKey, lead.state)
    if (lead.state === 'done') {
      // The lead finished: the open turn, if any, ended. Its row never starts a new turn.
      this.dates.turnDone(paneKey)
      return
    }
    if (lead.state !== 'working') {
      return
    }
    const at = lead.stateStartedAt
    const sessionId = linked.link.sessionId
    const opener = this.deps.turnOpener?.(sessionId)?.itemId ?? null
    // A working row that dates the ended turn read again is that turn, never a new one.
    if (this.dates.isEnded(paneKey, at)) {
      return
    }
    const openAt = this.dates.openAt(paneKey)
    if (openAt === at) {
      if (this.dates.retellOwed(paneKey)) {
        // Its predecessor's end was heard twice: the turn is told again from its row.
        this.dates.retellTaken(paneKey)
        this.retellTurn(paneKey, linked, at)
        return
      }
      if (this.dates.absorbedNextOwed(paneKey)) {
        // The host's next turn, taken from its row before its predecessor's end was heard: told
        // as its own now that the end is heard.
        this.dates.absorbTaken(paneKey)
        this.retellTurn(paneKey, linked, at)
        return
      }
      // A re-date of the told turn (its start moved from the send to its handover).
      return
    }
    if (previous === 'blocked' || previous === 'waiting') {
      // Resuming from an answered prompt: the row re-dates the turn joined at its prompt.
      this.dates.started(paneKey, at, opener)
      return
    }
    if (openAt !== undefined) {
      if (this.deps.chatTurnWaiting(sessionId)) {
        // A delivery the chat took waits to name its turn: a row under another opener dates a turn
        // of its own; under the same opener it joins the running one.
        this.dates.started(paneKey, at, opener)
        this.retellTurn(paneKey, linked, at)
        return
      }
      // Still working with no delivery waiting, a row under another opener is the host's next turn,
      // taken for the open one until its end is heard; under the same opener it re-dates it.
      this.dates.absorb(paneKey, at, opener)
      return
    }
    // No open turn followed: a working lead begins one.
    this.dates.started(paneKey, at, opener)
    this.retellTurn(paneKey, linked, at)
  }

  /** The row named this turn as its own: it is told, its id is its date. */
  private retellTurn(
    paneKey: string,
    linked: { link: ExternalConversationLink; workspace: { worktreeId: string } },
    at: number
  ): void {
    this.startedAt.set(paneKey, at)
    this.told.delete(paneKey)
    this.prompts.adopted.delete(paneKey)
    this.tell(paneKey, linked, at)
  }

  /** A chat linked mid-turn (a bot's shared Chat) joins that turn and its open prompt. */
  joined(paneKey: string, sessionId: string): void {
    const row = this.deps.readHookRow(paneKey)
    const linked = row?.structuredHost ? this.deps.linkedFor(paneKey) : null
    const lead = row ? leadOf(row) : null
    if (!linked || !lead || lead.state === 'done') {
      return
    }
    // The row may still date a turn that already ended: joining names no new turn then.
    if (this.dates.isEnded(paneKey, lead.stateStartedAt)) {
      return
    }
    this.leadState.set(paneKey, lead.state)
    this.dates.started(
      paneKey,
      lead.stateStartedAt,
      this.deps.turnOpener?.(sessionId)?.itemId ?? null
    )
    this.startedAt.set(paneKey, lead.stateStartedAt)
    this.tell(paneKey, linked, lead.stateStartedAt)
    this.news({ kind: 'prompt', sessionId })
  }

  /** A delivery an already linked chat took joins the turn begun in Orca it runs, which is the
   *  conversation's from then. An ended turn is never told again. */
  delivered(paneKey: string, sessionId: string): void {
    const at = this.startedAt.get(paneKey)
    const linked = this.deps.linkedFor(paneKey)
    if (at !== undefined && linked && !this.told.has(paneKey) && this.tell(paneKey, linked, at)) {
      this.news({ kind: 'prompt', sessionId })
    }
  }

  news(news: ChatNews): void {
    chatTurnsNews(
      {
        getGeneration: () => this.generation,
        startedAt: this.startedAt,
        told: this.told,
        dates: this.dates,
        prompts: this.prompts,
        toldLinks: this.toldLinks,
        workers: this.workers,
        deps: this.deps,
        turnOf: (paneKey) => this.turnOf(paneKey),
        shownPrompt: (linked, tellStart) => this.shownPrompt(linked, tellStart)
      },
      news
    )
  }

  /** Signed out or another account: a turn end still being read reaches no one. */
  reset(): void {
    this.generation += 1
    this.clear()
  }

  /** A watch went; a turn end still being read reaches the next one. */
  clear(): void {
    this.startedAt.clear()
    this.told.clear()
    this.dates.gap()
    this.prompts.clear()
    this.toldLinks.clear()
    this.leadState.clear()
    this.workers.clear()
  }
}
