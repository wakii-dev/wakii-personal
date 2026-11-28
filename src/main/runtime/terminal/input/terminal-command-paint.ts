import { createOsc133CommandFinishedScanner } from '../../../../shared/terminal/output/terminal-osc133-command-finished'
import type { DraftPasteMarkerSignal } from '../../../../shared/agent-launch/catalog/tui-agent-config-types'
import {
  createDraftPasteReadyScanner,
  type DraftPasteReadyScanner
} from '../../../../shared/agent-launch/startup/readiness/draft-paste-ready-scanner'
import { normalizeTerminalChunk } from '../output/terminal-ansi-normalization'
import { commandMarkAgent } from '../output/command-finish-arbiter'

import {
  AGENT_PAINT_SIGNALS,
  hasVisibleText,
  type CommandPaintMarks
} from './terminal-command-paint-signals'

export type { CommandPaintMarks } from './terminal-command-paint-signals'
type ComposerEntry = { scanner: DraftPasteReadyScanner; seen: boolean }

/** OSC 133;C follows the prompt/echo; only visible bytes after it prove the running command painted. */
export class TerminalCommandPaint {
  private awaitingPaint = false
  private repaintRequestable = false
  /** Between OSC 133;D and the next 133;C the shell owns the pane: no command is there to paint. */
  private betweenCommands = false
  /** When the current command started, or the reattach that hid its start; null before any marker. */
  private startedAt: number | null = null
  /** Whether this run saw the process start, or already fenced the reattach that hid it. */
  private reattach: 'unknown' | 'vouched' | 'armed' = 'unknown'
  /** A 133;C parsed since the last 133;D or reattach fence; later ones are the agent's own. */
  private startSeen = false
  /** A command finished or started since the reattach fence; lost output never erases it. */
  private boundarySinceReattach = false
  private repaintOffered = false
  /** The last read finished a command and started the next. Its reports are stamped after this
   *  observer runs, so none of them count; at the next read they are retired by identity (a
   *  millisecond clock cannot order them) and that read's arrival starts the new command. */
  private startFollowsFinishInRead = false
  private retiredTitleAt: number | null = null
  private retiredStatus: object | null = null
  /** When a report restored across the reattach was admitted for the process now running. */
  private restoredReportAt: number | null = null
  private markerEndInChunk = -1
  /** A 133;D an agent's pane sent: it holds until the arbiter's foreground read settles it. */
  private heldFinish = false
  /** The held finish's read also carried the next 133;C; it starts once the finish settles. */
  private heldStart = false
  private heldData = ''
  private heldAt = 0
  private heldReports: TerminalReportHolder | null = null
  private heldMarkerEnd = -1
  /** Armed at each command start; absent before the first marker, where no command is attributable. */
  private composers: Map<DraftPasteMarkerSignal, ComposerEntry> | null = null
  private readonly scanner = createOsc133CommandFinishedScanner(
    () => {},
    (endInChunk) => {
      this.markerEndInChunk = endInChunk
    }
  )

  observe(
    data: string,
    normalizedText: string,
    at: number,
    reports: TerminalReportHolder
  ): CommandPaintMarks {
    const marks: CommandPaintMarks = {}
    if (this.startFollowsFinishInRead) {
      this.startFollowsFinishInRead = false
      this.startedAt = at
      this.retiredTitleAt = reports.lastOscTitleAt ?? null
      this.retiredStatus = reports.lastExplicitAgentStatus ?? null
    }
    this.markerEndInChunk = -1
    const finishEnd = this.scanner.scan(data)
    // An agent's own marks are the arbiter's to settle: a foreground read proves the shell took
    // the pane back before the finish counts, so the finish (and a start in the same read) hold.
    const hold = commandMarkAgent(reports as Parameters<typeof commandMarkAgent>[0]) !== null
    if (finishEnd > this.markerEndInChunk) {
      if (hold) {
        this.heldFinish = true
        this.heldStart = false
        this.heldData = data
        this.heldMarkerEnd = this.markerEndInChunk
        this.heldAt = at
        this.heldReports = reports
        marks.finishHeld = true
        return marks
      }
      // Why keep plain paint: with the shell in front, a command that printed and returned (a
      // background launch) is at rest; but no agent's composer, nor its ready screen (the evidence
      // source closes screen lanes here), speaks for whatever starts next.
      if (this.markerEndInChunk !== -1) {
        this.awaitingPaint = !hasVisibleText(
          normalizeTerminalChunk(data.slice(this.markerEndInChunk)).text
        )
      }
      this.betweenCommands = true
      this.boundarySinceReattach = this.reattach === 'armed'
      // Why identity at the finish: a gap later clears betweenCommands, and the finished
      // program's reports must stay retired even then.
      this.retiredTitleAt = reports.lastOscTitleAt ?? null
      this.retiredStatus = reports.lastExplicitAgentStatus ?? null
      this.startSeen = false
      this.repaintRequestable = false
      this.composers = new Map()
      return marks
    }
    if (this.markerEndInChunk !== -1) {
      if (hold && finishEnd !== -1) {
        this.heldFinish = true
        this.heldStart = true
        this.heldData = data
        this.heldMarkerEnd = this.markerEndInChunk
        this.heldAt = at
        this.heldReports = reports
        marks.finishHeld = true
        marks.heldFinishStarted = true
        return marks
      }
      // Why only at a boundary: an agent that writes its own 133;C mid-session is not a new command.
      // Why a finish before it too: then this C starts the next command, not the agent's own.
      if (!this.startSeen || finishEnd !== -1) {
        this.startedAt = at
        this.startSeen = true
        this.startFollowsFinishInRead = finishEnd !== -1
        this.restoredReportAt = null
        this.boundarySinceReattach = this.reattach === 'armed'
        // Why identity too: a report from the last command can share this read's millisecond.
        if (finishEnd === -1) {
          this.retiredTitleAt = reports.lastOscTitleAt ?? null
          this.retiredStatus = reports.lastExplicitAgentStatus ?? null
        }
      }
      this.betweenCommands = false
      this.repaintRequestable = false
      // Why the rest of this chunk counts: a fast binary can paint in the same read as the marker.
      const commandOutput = data.slice(this.markerEndInChunk)
      this.awaitingPaint = !hasVisibleText(normalizeTerminalChunk(commandOutput).text)
      this.composers = new Map(
        AGENT_PAINT_SIGNALS.map((signal) => [
          signal,
          { scanner: createDraftPasteReadyScanner(signal), seen: false }
        ])
      )
      this.observeComposers(commandOutput)
      return marks
    }
    if (this.heldFinish) {
      // Held output before settlement changes nothing the held read has not already seen.
      return marks
    }
    if (this.betweenCommands) {
      return marks
    }
    if (this.awaitingPaint && hasVisibleText(normalizedText)) {
      this.awaitingPaint = false
      this.repaintRequestable = false
    }
    this.observeComposers(data)
    return marks
  }

  /** The arbiter settled a held agent-pane mark: `finished` applies it, false drops it. */
  settleHeldFinish(finished: boolean): void {
    if (!this.heldFinish) {
      return
    }
    const data = this.heldData
    const at = this.heldAt
    const reports = this.heldReports ?? {
      lastOscTitleAt: null,
      lastExplicitAgentStatus: null
    }
    this.heldFinish = false
    const heldStart = this.heldStart
    this.heldStart = false
    this.heldData = ''
    this.heldReports = null
    const markerEnd = this.heldMarkerEnd
    this.heldMarkerEnd = -1
    if (!finished) {
      return
    }
    // The held finish applies as a shell-front finish would.
    this.markerEndInChunk = markerEnd
    if (this.markerEndInChunk !== -1) {
      this.awaitingPaint = !hasVisibleText(
        normalizeTerminalChunk(data.slice(this.markerEndInChunk)).text
      )
    }
    this.betweenCommands = true
    this.boundarySinceReattach = this.reattach === 'armed'
    this.retiredTitleAt = reports.lastOscTitleAt ?? null
    this.retiredStatus = reports.lastExplicitAgentStatus ?? null
    this.startSeen = false
    this.repaintRequestable = false
    this.composers = new Map()
    if (heldStart) {
      // The held read's 133;C starts the next command, exactly as a live start would.
      this.startedAt = at
      this.startSeen = true
      this.restoredReportAt = null
      this.betweenCommands = false
      const commandOutput = data.slice(Math.max(markerEnd, 0))
      this.awaitingPaint = !hasVisibleText(normalizeTerminalChunk(commandOutput).text)
      this.composers = new Map(
        AGENT_PAINT_SIGNALS.map((signal) => [
          signal,
          { scanner: createDraftPasteReadyScanner(signal), seen: false }
        ])
      )
      this.observeComposers(commandOutput)
    }
  }

  private observeComposers(data: string): void {
    if (!this.composers || data.length === 0) {
      return
    }
    for (const composer of this.composers.values()) {
      if (!composer.seen && composer.scanner.observe(data).ready) {
        composer.seen = true
      }
    }
  }

  /** A reattached process's command start predates this observer, so only its next visible paint
   *  speaks for it; the screen it left may be an earlier program's. Once per process, and never for
   *  one this run saw start or whose command start it has parsed. `attached`: its output now reaches
   *  this observer, so a repaint it is asked for would be seen. */
  awaitReattachedPaint(at: number, attached: boolean): void {
    if (this.reattach === 'unknown' && this.startedAt === null) {
      this.reattach = 'armed'
      this.startedAt = at
      this.startSeen = false
      this.awaitingPaint = true
      this.composers = null
    }
    if (attached && this.reattach === 'armed' && !this.repaintOffered) {
      this.repaintOffered = true
      this.repaintRequestable = this.awaitingPaint && !this.startSeen
    }
  }

  /** A retained screen frame is proven to speak for the command now running: settle the reattach
   *  fence the same way a seen start would. */
  vouchRetainedPaint(): void {
    if (this.reattach === 'armed' && !this.startSeen) {
      this.startedAt = null
      this.awaitingPaint = false
      this.repaintRequestable = false
    }
    this.reattach = 'vouched'
  }

  /** Whether this run's paint evidence is attributed to the command it started (not a reattach's
   *  leftover screen): the ledger records only then. */
  hasAttributedPaint(): boolean {
    return this.reattach !== 'armed' && !this.awaitingPaint
  }

  /** This run saw the process start: drop a fence a racing inventory armed before any command start. */
  vouchSpawn(): void {
    if (this.reattach === 'armed' && !this.startSeen) {
      this.startedAt = null
      this.awaitingPaint = false
      this.repaintRequestable = false
    }
    this.reattach = 'vouched'
  }

  /** Output was lost: paint and boundaries since are unknown. A reattach fence still awaiting its
   *  command keeps holding; otherwise every report and any paint count, as with no markers, except
   *  the reports a seen boundary already retired. */
  noteGap(): void {
    this.scanner.reset()
    if (this.awaitsReattachedCommand()) {
      return
    }
    this.startedAt = null
    this.startSeen = false
    this.startFollowsFinishInRead = false
    this.betweenCommands = false
    this.awaitingPaint = false
    this.composers = null
    this.repaintRequestable = false
    this.restoredReportAt = null
  }

  /** A command finished or started since the reattach fence: the program it hid may be gone. */
  hasBoundarySinceReattach(): boolean {
    return this.boundarySinceReattach
  }

  /** A reattach fence with no command boundary since: the program it hid is still the one running. */
  awaitsReattachedCommand(): boolean {
    return this.reattach === 'armed' && !this.startSeen && !this.betweenCommands
  }

  admitRestoredReport(at: number): void {
    this.restoredReportAt = at
  }

  /** Whether the pane's status, last titled at `titleObservedAt`, speaks for the command now running. */
  isCurrentStatus(titleObservedAt: number | null | undefined): boolean {
    return this.isCurrentReport(
      Math.max(titleObservedAt ?? -Infinity, this.restoredReportAt ?? -Infinity)
    )
  }

  /** Whether this title or status is one a finish-then-start read carried or left in place. */
  isRetired(report: { titleAt?: number | null; status?: object | null }): boolean {
    return (
      (report.titleAt != null && report.titleAt === this.retiredTitleAt) ||
      (report.status != null && report.status === this.retiredStatus)
    )
  }

  /** True once per reattach while nothing has painted: the one repaint request it allows. */
  takeReattachedRepaintRequest(): boolean {
    const take = this.repaintRequestable
    this.repaintRequestable = false
    return take
  }

  /** The re-ask found nothing to repaint: the pane keeps asking until paint lands. */
  returnReattachedRepaintRequest(): void {
    this.repaintRequestable = true
  }

  /** Whether the agent's own report at `observedAt` speaks for the command now running. */
  isCurrentReport(observedAt: number | null | undefined): boolean {
    if (this.betweenCommands || this.startFollowsFinishInRead) {
      return false
    }
    return (
      this.startedAt === null || (typeof observedAt === 'number' && observedAt >= this.startedAt)
    )
  }

  /** A command finished and no next one started: the shell owns the pane. */
  isBetweenCommands(): boolean {
    return this.betweenCommands
  }

  hasPainted(): boolean {
    return !this.awaitingPaint
  }

  /** Whether the agent's own composer marker has arrived since the command started; before any
   *  marker, whether it painted, like `hasPainted`. */
  hasAgentComposer(signal: DraftPasteMarkerSignal): boolean {
    return this.composers === null
      ? !this.awaitingPaint
      : (this.composers.get(signal)?.seen ?? false)
  }
}

import type { TerminalReportHolder } from './terminal-command-paint-record'
export type {
  TerminalReportHolder,
  TerminalCommandPaintRecord
} from './terminal-command-paint-record'
export {
  observeTerminalCommandPaint,
  awaitReattachedTerminalPaint,
  vouchTerminalSpawn,
  isCurrentCommandReport,
  isCurrentFirstPartyReport,
  admitRestoredTerminalReport,
  isCurrentCommandStatus,
  hasCommandBoundarySinceReattach,
  isShellInFront,
  takeReattachedRepaintRequest,
  hasTerminalCommandPainted,
  hasTerminalAgentPainted
} from './terminal-command-paint-record'
