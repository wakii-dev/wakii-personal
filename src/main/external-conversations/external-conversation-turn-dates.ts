// A chat turn's identity on its status row: the lead's `stateStartedAt` stays pinned for a working
// run, so the dates a turn's row showed (its start, and each re-date of the same turn) name that turn.
// Once the turn ends they name the ended turn, so a row still showing one of them is that turn read
// again, never a new one. A real next turn shows its own date, whatever its clock.

import type { AgentStatusIpcPayload } from '../../shared/agent-status/contracts/agent-status-ipc-payload'
import { conversationWorking, leadOf } from './external-conversation-turn-state'

// Re-dates of one turn are few; past this the oldest after the told start go.
const MAX_DATES = 16

// What one heard turn end did to the followed turns: it ended the turn a newer one had replaced, it
// was a second end for a turn already replaced (its row tells it again), or it ended the open turn.
export type TurnEndHeard = 'replaced' | 'phantom' | 'ended' | 'none'

export class TurnDates {
  private readonly open = new Map<string, number[]>()
  // The message that opened each open turn on its host, once seen: a row under another opener is the
  // host's next turn, never this one's. '' for a turn whose opener couldn't be read: another row
  // with no readable opener re-dates it too (both unknowns read as the same turn).
  private readonly openers = new Map<string, string>()
  private readonly ended = new Map<string, ReadonlySet<number>>()
  // Turns newer ones replaced before their ends were heard, oldest replaced first: each end is
  // owed to them in order, not to the newer turn.
  private readonly replaced = new Map<string, number[][]>()
  // An open turn taken for the row's next turn (a different opener read before its predecessor's
  // end): its own start is told once that end is heard, never before.
  private readonly absorbed = new Set<string>()
  // The replaced turn's end was heard: the open turn's own first end is a second telling, not an end.
  private readonly predecessorEnded = new Set<string>()
  // A turn told again after that second end: its row tells it once, then its next end ends it.
  private readonly owedRetell = new Set<string>()

  /** A new turn begins on this date: the ended turn's dates no longer matter. A waiting delivery of
   *  the same opener's turn joins it (another date of the same turn, ended by one end). */
  started(paneKey: string, at: number, opener?: string | null): void {
    const before = this.open.get(paneKey)
    // The open turn told again under its own date: still that turn.
    if (before?.includes(at)) {
      return
    }
    if (before && opener !== undefined && (this.openers.get(paneKey) ?? '') === (opener ?? '')) {
      this.add(paneKey, at)
      return
    }
    if (before) {
      this.pushReplaced(paneKey, before)
    }
    this.open.set(paneKey, [at])
    this.ended.delete(paneKey)
    this.absorbed.delete(paneKey)
    this.predecessorEnded.delete(paneKey)
    this.owedRetell.delete(paneKey)
    // null: taken over mid-run with its opener unreadable; undefined: not running on its host yet.
    if (opener !== undefined) {
      this.openers.set(paneKey, opener ?? '')
    } else {
      this.openers.delete(paneKey)
    }
  }

  /** The open turn's row shows this date too, its start re-dated, only while the host still runs the
   *  turn `opener` opened. */
  showed(paneKey: string, at: number, opener: string | null): void {
    const known = this.openers.get(paneKey)
    if (!opener || known === '' || (known !== undefined && known !== opener)) {
      return
    }
    this.openers.set(paneKey, opener)
    this.add(paneKey, at)
  }

  /** A turn taken over mid-run (a watch's snapshot, an adopted prompt) shows this date. */
  tookOver(paneKey: string, at: number, opener: string | undefined): void {
    if (!this.openers.has(paneKey)) {
      this.openers.set(paneKey, opener ?? '')
    }
    this.add(paneKey, at)
  }

  /** The open turn's row shows this date. Under the same opener it re-dates that turn; under another
   *  it is taken for the host's next turn, whose own telling waits for its predecessor's end. */
  absorb(paneKey: string, at: number, opener: string | null): 'redated' | 'next' {
    const known = this.openers.get(paneKey)
    // Unknown openers read alike on both sides: '' never proves a re-date onto a named opener.
    if (known !== undefined && known === (opener ?? '')) {
      this.add(paneKey, at)
      return 'redated'
    }
    const before = this.open.get(paneKey)
    if (before) {
      this.pushReplaced(paneKey, before)
    }
    this.open.set(paneKey, [at])
    this.openers.set(paneKey, opener ?? '')
    this.absorbed.add(paneKey)
    return 'next'
  }

  /** The open turn joined the replaced chain: its dates stay owed an end, whatever comes later. */
  private pushReplaced(paneKey: string, dates: number[]): void {
    const chain = this.replaced.get(paneKey) ?? []
    chain.push(dates)
    this.replaced.set(paneKey, chain)
  }

  private add(paneKey: string, at: number): void {
    const dates = this.open.get(paneKey) ?? []
    if (!dates.includes(at)) {
      // The told start is kept; the oldest re-date after it goes first.
      const next = [...dates, at]
      this.open.set(
        paneKey,
        next.length > MAX_DATES ? next.slice(0, 1).concat(next.slice(1 - MAX_DATES)) : next
      )
    }
  }

  /** The date the open turn is followed under now. */
  openAt(paneKey: string): number | undefined {
    const dates = this.open.get(paneKey)
    return dates?.at(-1)
  }

  /** The opener the open turn is followed under, once seen. */
  openerOf(paneKey: string): string | undefined {
    return this.openers.get(paneKey)
  }

  /** Whether the open turn is an absorbed next turn (never told on its own yet). */
  isAbsorbed(paneKey: string): boolean {
    return this.absorbed.has(paneKey)
  }

  /** Whether an absorbed next turn's predecessor's end was heard, so its row tells it as its own. */
  absorbedNextOwed(paneKey: string): boolean {
    return this.absorbed.has(paneKey) && this.predecessorEnded.has(paneKey)
  }

  /** The absorbed turn was told as its own from its row. */
  absorbTaken(paneKey: string): void {
    this.absorbed.delete(paneKey)
    this.predecessorEnded.delete(paneKey)
  }

  /** Whether the open turn's row still owes the telling of a turn told again. */
  retellOwed(paneKey: string): boolean {
    return this.owedRetell.has(paneKey)
  }

  /** The row told it. */
  retellTaken(paneKey: string): void {
    this.owedRetell.delete(paneKey)
  }

  /** A turn end was heard. The replaced turn's end keeps the newer turn running; a second end for a
   *  turn already replaced arms its row's telling; otherwise the open turn ended. */
  endedTurn(paneKey: string): TurnEndHeard {
    const replaced = this.replaced.get(paneKey)
    if (replaced) {
      this.replaced.delete(paneKey)
      this.mergeEnded(paneKey, replaced.flat())
      this.predecessorEnded.add(paneKey)
      return 'replaced'
    }
    if (this.predecessorEnded.has(paneKey)) {
      this.predecessorEnded.delete(paneKey)
      this.owedRetell.add(paneKey)
      return 'phantom'
    }
    const dates = this.open.get(paneKey)
    this.open.delete(paneKey)
    this.openers.delete(paneKey)
    this.absorbed.delete(paneKey)
    this.predecessorEnded.delete(paneKey)
    if (dates) {
      this.mergeEnded(paneKey, dates)
      return 'ended'
    }
    // No turn was open: an end heard across a gap or told twice. Ended turns stay ended (the gap()
    // contract) — their dates still name that turn on its row.
    return 'none'
  }

  /** The lead read done: the open turn, if any, ended, whatever ends were heard before. */
  turnDone(paneKey: string): void {
    this.predecessorEnded.delete(paneKey)
    this.owedRetell.delete(paneKey)
    const replaced = this.replaced.get(paneKey)?.flat() ?? []
    this.replaced.delete(paneKey)
    const dates = this.open.get(paneKey)
    this.open.delete(paneKey)
    this.openers.delete(paneKey)
    this.absorbed.delete(paneKey)
    const all = dates ? [...replaced, ...dates] : replaced
    if (all.length > 0) {
      this.mergeEnded(paneKey, all)
    } else {
      this.ended.delete(paneKey)
    }
  }

  /** Ended turns keep their dates even as another chain ends: a row of any of them is that turn
   *  read again, never a new one. */
  private mergeEnded(paneKey: string, dates: number[]): void {
    const merged = new Set(this.ended.get(paneKey) ?? [])
    for (const date of dates) {
      merged.add(date)
    }
    this.ended.set(paneKey, merged)
  }

  /** The told start of the ended turn, for an end heard of a turn a newer one replaced. */
  endedStart(paneKey: string): number | null {
    const dates = this.ended.get(paneKey)
    if (!dates || dates.size === 0) {
      return null
    }
    return Math.min(...dates)
  }

  /** Whether a working row's date is the ended turn's. */
  isEnded(paneKey: string, at: number): boolean {
    return this.ended.get(paneKey)?.has(at) === true
  }

  /** Whether the chat's lead works on a turn now, not on the ended turn's row read again. */
  leadWorking(paneKey: string, row: AgentStatusIpcPayload | null): boolean {
    return conversationWorking(row) && !(row && this.isEnded(paneKey, leadOf(row).stateStartedAt))
  }

  forget(paneKey: string): void {
    this.open.delete(paneKey)
    this.replaced.delete(paneKey)
    this.openers.delete(paneKey)
    this.ended.delete(paneKey)
    this.absorbed.delete(paneKey)
    this.predecessorEnded.delete(paneKey)
    this.owedRetell.delete(paneKey)
  }

  /** A watch went: no open turn is followed across the gap. Ended turns stay ended, and a replaced
   *  turn's end is still owed. */
  gap(): void {
    this.open.clear()
    this.openers.clear()
    this.absorbed.clear()
    this.predecessorEnded.clear()
    this.owedRetell.clear()
  }

  /** Keeps only these chats' dates: a chat closed or unlinked while nothing watched has none. */
  retain(paneKeys: ReadonlySet<string>): void {
    for (const map of [this.open, this.openers, this.ended, this.replaced]) {
      for (const paneKey of map.keys()) {
        if (!paneKeys.has(paneKey)) {
          map.delete(paneKey)
        }
      }
    }
    for (const set of [this.absorbed, this.predecessorEnded, this.owedRetell]) {
      for (const paneKey of set) {
        if (!paneKeys.has(paneKey)) {
          set.delete(paneKey)
        }
      }
    }
  }

  clear(): void {
    this.open.clear()
    this.replaced.clear()
    this.openers.clear()
    this.ended.clear()
    this.absorbed.clear()
    this.predecessorEnded.clear()
    this.owedRetell.clear()
  }
}
