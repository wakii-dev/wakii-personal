// Item 6 — room live (renderer): the room answers, at a glance, who is doing what, whether
// anything is wrong and what just happened. Strip (C1/C2) from the sessions and messages the room
// already has; the timeline's main-side system lines (author kind 'system') draw as muted rows,
// coalesced to at most one per kind+bot per minute (B1). System lines never obey reply mode.
import { useState } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import { useUiLanguageRevision } from '@/i18n/use-ui-language-revision'
import { cn } from '@/lib/class-names'
import type { BotGroupMessage } from '../../../../shared/bots/bot-group'

/** The three live task states the strip shows; Done and hidden statuses stay out. */
export type RoomTaskState = 'working' | 'waiting' | 'needs-you'

export type BotGroupSystemLine = {
  id: string
  /** The lifecycle stage the line marks; the coalesce key's kind. */
  kind: string
  /** The member the line is about, when it has one. */
  bot: string | null
  at: number
}

/** The system line's words: main-side writes them, the row may coalesce but never rewrite. */
export function botGroupSystemLine(message: BotGroupMessage): BotGroupSystemLine | null {
  if (message.author.kind !== 'system') {
    return null
  }
  return {
    id: message.id,
    kind: message.lifecycle?.stage ?? 'progress',
    bot: message.author.name ?? null,
    at: message.createdAt
  }
}

/** B1: the ids of the room's system lines that minute-coalescing hides — at most one line per
 *  kind+bot per minute, the bucket's newest shown, so three members working in parallel stop the
 *  room from filling with 'took the dispatch' rows. */
export function coalescedSystemLineIds(
  messages: BotGroupMessage[],
  minuteMs = 60_000
): Set<string> {
  const lines = messages
    .map(botGroupSystemLine)
    .filter((line): line is BotGroupSystemLine => line !== null)
  const kept = new Map<string, BotGroupSystemLine>()
  for (const line of lines) {
    const bucket = `${line.kind}:${line.bot ?? ''}:${Math.floor(line.at / minuteMs)}`
    const current = kept.get(bucket)
    if (current === undefined || line.at >= current.at) {
      kept.set(bucket, line)
    }
  }
  const keptIds = new Set([...kept.values()].map((line) => line.id))
  return new Set(lines.filter((line) => !keptIds.has(line.id)).map((line) => line.id))
}

/** A3: the timeline's verdict row — `⚙ warden finished — ok`; a failed or interrupted turn reads
 *  red and alerts. Always drawn: system lines never obey reply mode. */
export function BotGroupSystemLineRow({
  message
}: {
  message: BotGroupMessage
}): React.JSX.Element {
  const t = useTranslate()
  useUiLanguageRevision()
  const problem =
    message.lifecycle?.outcome === 'failed' || message.lifecycle?.outcome === 'interrupted'
  // Cron 🛑 (spec v2, chốt captain 3): a failed autonomy alert reads with the stop sign, red.
  const cron = message.lifecycle?.stage === 'cron'
  return (
    <p
      data-group-system-line={message.lifecycle?.stage ?? 'progress'}
      data-group-system-outcome={message.lifecycle?.outcome}
      role={problem ? 'alert' : undefined}
      className={cn(
        'text-center text-xs text-chat-foreground-faint',
        problem && 'text-destructive'
      )}
    >
      {cron && problem && !message.text.startsWith('🛑') ? '🛑 ' : ''}
      {message.text ||
        (message.lifecycle?.stage === 'settled'
          ? t('bots.groups.systemSettled', '⚙ {{name}} finished', {
              name: message.author.kind === 'system' ? (message.author.name ?? '') : ''
            })
          : t('bots.groups.systemStarted', '{{name}} took the dispatch', {
              name: message.author.kind === 'system' ? (message.author.name ?? '') : ''
            }))}
    </p>
  )
}

export type RoomLiveSeat = { botId: string; name: string; task: string | null }
/** A problem's words: a raw error when one is stored, else a code the strip translates. */
export type RoomLiveProblem = {
  id: string
  name: string
  text: string | null
  at: number
  code?: 'undelivered' | 'unanswered' | 'cron-failed' | 'cron-interrupted'
}

/** The dispatch brief of a member's latest turn: the line it last worked from, cut to one line. */
function latestTurnTask(
  messages: readonly BotGroupMessage[],
  botId: string,
  max = 48
): string | null {
  for (let at = messages.length - 1; at >= 0; at -= 1) {
    const message = messages[at]
    if (message.author.kind === 'system') {
      continue
    }
    if (message.turns.some((turn) => turn.botId === botId && !turn.revoked)) {
      const line = message.text.split('\n', 1)[0]?.trim() ?? ''
      return line.length > max ? `${line.slice(0, max - 1)}…` : line || null
    }
  }
  return null
}

/** C1: the room's seats that are working, each with what it last worked from. */
export function roomLiveSeats(
  members: readonly { botId: string; name: string; working: boolean }[],
  messages: readonly BotGroupMessage[]
): RoomLiveSeat[] {
  return members
    .filter((member) => member.working)
    .map((member) => ({
      botId: member.botId,
      name: member.name,
      task: latestTurnTask(messages, member.botId)
    }))
}

/** C2: a settled turn's stored error, a member question that failed or stays unanswered, and a
 *  cron/autonomy alert (🛑) the runtime wrote. Oldest first, so the strip's list reads like the
 *  room's story. Worded pieces come back as codes — the strip translates them. */
export function roomLiveProblems(messages: readonly BotGroupMessage[]): RoomLiveProblem[] {
  const problems: RoomLiveProblem[] = []
  for (const message of messages) {
    for (const turn of message.turns) {
      if (turn.error) {
        problems.push({
          id: turn.operationId,
          name: turn.botName,
          text: turn.error,
          at: message.createdAt
        })
      }
    }
    for (const ask of message.remoteAsks ?? []) {
      const unanswered =
        ask.reply === undefined && (ask.state === 'sent' || ask.state === 'unknown')
      if (ask.state === 'failed') {
        problems.push({
          id: `${message.id}:${ask.requestId}`,
          name: ask.name,
          text: ask.error ?? null,
          at: message.createdAt,
          code: ask.error ? undefined : 'undelivered'
        })
      } else if (unanswered) {
        problems.push({
          id: `${message.id}:${ask.requestId}`,
          name: ask.name,
          text: null,
          at: message.createdAt,
          code: 'unanswered'
        })
      }
    }
    // Cron 🛑 (spec v2, chốt captain 3): autonomy cron's failed alert counts as a problem.
    if (
      message.author.kind === 'system' &&
      message.lifecycle?.stage === 'cron' &&
      (message.lifecycle.outcome === 'failed' || message.lifecycle.outcome === 'interrupted')
    ) {
      problems.push({
        id: message.id,
        name: message.author.name ?? 'cron',
        text: message.text || null,
        at: message.createdAt,
        code:
          message.lifecycle.outcome === 'failed'
            ? 'cron-failed'
            : ('cron-interrupted' as RoomLiveProblem['code'])
      })
    }
  }
  return problems
}

const SEAT_DOT: Record<string, string> = {
  working: 'animate-pulse bg-agent-working'
}

/** A problem's display words: a stored error reads as is; a coded one translates in the UI's language. */
function problemText(
  problem: RoomLiveProblem,
  t: (key: string, fallback: string) => string
): string {
  return (
    problem.text ??
    (problem.code === 'undelivered'
      ? t('bots.groups.problemUndelivered', 'could not be delivered')
      : problem.code === 'unanswered'
        ? t('bots.groups.problemUnanswered', 'no answer yet')
        : problem.code === 'cron-failed'
          ? t('bots.groups.systemCronFailed', '🛑 autonomy cron failed')
          : problem.code === 'cron-interrupted'
            ? t('bots.groups.systemCronInterrupted', '🛑 autonomy cron interrupted')
            : '')
  )
}

/** C1+C2: the strip at the room's top — who is working and at what, and a red chip counting the
 *  open problems, whose click lists them. Nothing to say means nothing drawn. */
export function BotGroupRoomStrip({
  seats,
  problems
}: {
  seats: readonly RoomLiveSeat[]
  problems: readonly RoomLiveProblem[]
}): React.JSX.Element | null {
  const t = useTranslate()
  useUiLanguageRevision()
  const [open, setOpen] = useState(false)
  if (seats.length === 0 && problems.length === 0) {
    return null
  }
  return (
    <div
      data-testid="bot-group-room-strip"
      className="flex flex-wrap items-center gap-x-2 gap-y-1 border-b border-border px-3 py-1.5 text-[11px] leading-4"
    >
      {seats.length > 0 ? (
        <span className="text-chat-foreground-faint">
          {t('bots.groups.roomWorkingCount', '{{count}} working', { count: seats.length })}
        </span>
      ) : null}
      {seats.map((seat) => (
        <span key={seat.botId} className="flex min-w-0 items-center gap-1" data-room-live-seat>
          <span aria-hidden className={cn('size-1.5 shrink-0 rounded-full', SEAT_DOT.working)} />
          <span className="font-medium text-chat-foreground">{seat.name}</span>
          {seat.task ? <span className="truncate text-muted-foreground">· {seat.task}</span> : null}
        </span>
      ))}
      {problems.length > 0 ? (
        <button
          type="button"
          data-testid="bot-group-room-problems"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className="rounded-full bg-destructive/15 px-1.5 py-0.5 font-semibold text-destructive"
        >
          {t('bots.groups.roomOpenProblems', '{{count}} open problems', {
            count: problems.length
          })}
        </button>
      ) : null}
      {open
        ? problems.map((problem) => (
            <span
              key={problem.id}
              data-room-live-problem
              className="w-full truncate text-destructive/90"
            >
              {problem.name}: {problemText(problem, t)}
            </span>
          ))
        : null}
    </div>
  )
}

export type RoomMemberLive = {
  bot: { id: string; name: string }
  /** The room's seat says the bot is working, or its native session answers working right now. */
  working: boolean
  /** The dispatch brief of the working session's latest turn; a seat without a live session has none. */
  doing: string | null
}

/** A2 strip IPC: the room's members merged with their live sessions. Merge by lower-case name
 *  (session rows carry the account-side spelling); a session that answers working wins over the
 *  seat's state, and its latest-turn brief rides along as the member's side line. */
export function roomMembersLive(
  bots: readonly { id: string; name: string }[],
  sessions: readonly { name: string; agent?: string; state: string; task: string }[],
  workingBotIds: ReadonlySet<string>
): RoomMemberLive[] {
  return bots.map((bot) => {
    const session = sessions.find((entry) => entry.name.toLowerCase() === bot.name.toLowerCase())
    const sessionWorking = session?.state === 'working'
    return {
      bot: { id: bot.id, name: bot.name },
      working: sessionWorking || workingBotIds.has(bot.id),
      doing: sessionWorking ? session?.task || null : null
    }
  })
}
