// Room viz hướng B "Presence tiles" (spec designer direction-B-spec.md, owner
// duyệt B 2026-12-13): dải tiles đầu room — tile "Cần bạn duyệt" gộp cross-task
// (đầu dải, 330px, nổi nhất), 1 tile/bot đang chạy thật (duration tick 30s
// client-side, không poll), presence bar tổng (live/chờ duyệt/rảnh + cập nhật
// HH:MM). Tile duyệt tái dùng đúng nguồn + RPC của BotGroupApprovalDock
// (session prompts + hold respond option). Sysblock tách sự kiện hệ thống khỏi
// lời nói — kênh hiện hành chưa có system events trong room timeline → ẩn rỗng.
import { useEffect, useMemo, useState } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import { useUiLanguageRevision } from '@/i18n/use-ui-language-revision'
import { cn } from '@/lib/class-names'
import type { BotGroup, BotGroupMessage } from '../../../../shared/bots/bot-group'
import type { Bot } from '../../../../shared/bot-types'
import {
  chatApprovalFromJournal,
  type ChatApproval
} from '../../../../shared/native-chat/input/native-chat-interactive-prompt'
import {
  botGroupSystemLine,
  coalescedSystemLineIds,
  roomLiveProblems,
  roomLiveSeats,
  type BotGroupSystemLine,
  type RoomLiveProblem,
  type RoomLiveSeat
} from './bot-group-room-live'
import { useStructuredPromptResponseHold } from '../native-chat/prompts/use-structured-prompt-response-hold'
import type { BotGroupSession } from './BotGroupSessionReader'

const TILE_MAX = 6
const TICK_MS = 30_000
const SYS_COLLAPSE_AT = 8

/** "14m"; quá 60 phút thành "1h 05m" (spec §4.1). */
export function formatDuration(ms: number): string {
  const minutes = Math.max(0, Math.round(ms / 60_000))
  if (minutes < 60) {
    return `${minutes}m`
  }
  return `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, '0')}m`
}

/** Duyệt = option đầu không declines; từ chối = option đầu declines (chatApprovalFromJournal). */
export function approvalActions(approval: ChatApproval): {
  approve: string | null
  reject: string | null
} {
  return {
    approve: approval.options.find((option) => !option.declines)?.send ?? null,
    reject: approval.options.find((option) => option.declines)?.send ?? null
  }
}

function clock(at: number): string {
  return new Date(at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

function botName(bots: readonly Bot[], group: BotGroup, botId: string): string {
  return bots.find((bot) => bot.id === botId && bot.hostId === group.hostId)?.name ?? botId
}

type WaitingEntry = {
  botId: string
  name: string
  session: BotGroupSession
  prompt: BotGroupSession['prompts'][number]
}

function PresenceTile({
  seat,
  blocked
}: {
  seat: RoomLiveSeat
  blocked: boolean
}): React.JSX.Element {
  // Duration: mốc = lần đầu thấy bot working trong phiên bar này (re-mount =
  // re-sync, không cộng dồn mù qua phiên — spec §4.1). Session chưa có startedAt.
  const [since] = useState(() => Date.now())
  const [now, setNow] = useState(since)
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), TICK_MS)
    return () => window.clearInterval(timer)
  }, [])
  const t = useTranslate()
  return (
    <div
      data-testid="presence-tile"
      className="room-rail-card-enter flex min-w-44 flex-1 flex-col rounded-xl border border-border bg-card p-2 shadow-xs transition-colors hover:border-ring motion-reduce:transition-none"
    >
      <div className="flex items-center gap-1.5">
        <span
          aria-hidden
          className={cn(
            'size-[7px] shrink-0 rounded-full',
            blocked ? 'bg-destructive' : 'animate-pulse bg-chart-2 motion-reduce:animate-none'
          )}
        />
        <span className="min-w-0 truncate text-xs font-semibold text-foreground">{seat.name}</span>
        <span
          className={cn(
            'ml-auto flex-none font-mono text-[10px]',
            blocked ? 'text-destructive' : 'text-chart-2'
          )}
        >
          {formatDuration(now - since)}
        </span>
      </div>
      {seat.task ? (
        <p className="mt-1 truncate text-[11px] leading-4 text-chat-foreground">{seat.task}</p>
      ) : null}
      <p className="mt-auto flex items-center gap-1 border-t border-border pt-1 text-[10px] text-muted-foreground">
        <span
          aria-hidden
          className={cn('size-1 rounded-full', blocked ? 'bg-destructive' : 'bg-muted-foreground')}
        />
        <span className="font-mono">
          {t('bots.groups.presenceStarted', 'bắt đầu {{time}}', { time: clock(since) })}
        </span>
      </p>
    </div>
  )
}

function ApprovalRow({ entry }: { entry: WaitingEntry }): React.JSX.Element {
  const t = useTranslate()
  // Đúng RPC của BotGroupApprovalDock: hold trả option, release khi session thay đổi.
  const hold = useStructuredPromptResponseHold(entry.session.respond)
  const approval =
    entry.prompt.body.kind === 'approval' ? chatApprovalFromJournal(entry.prompt.body) : null
  const actions = approval ? approvalActions(approval) : { approve: null, reject: null }
  const title = approval ? (approval.displayName ?? approval.title) : entry.name
  return (
    <div
      data-testid="approval-row"
      className="flex items-center gap-2 border-t border-[color-mix(in_srgb,var(--destructive)_16%,var(--border))] py-1.5"
    >
      <div className="min-w-0 flex-1">
        <p className="truncate text-[11px] font-semibold text-foreground">{title}</p>
        {approval?.toolName ? (
          <p className="truncate font-mono text-[10px] text-muted-foreground">
            {entry.name} · {approval.toolName}
          </p>
        ) : null}
      </div>
      {actions.approve !== null ? (
        <button
          type="button"
          data-testid="approval-approve"
          onClick={() =>
            void hold.respond(entry.prompt, { kind: 'option', optionId: actions.approve! })
          }
          className="flex-none rounded-full bg-foreground px-2 py-0.5 text-[10px] font-semibold text-background"
        >
          {t('bots.groups.presenceApprove', 'Duyệt')}
        </button>
      ) : null}
      {actions.reject !== null ? (
        <button
          type="button"
          data-testid="approval-reject"
          onClick={() =>
            void hold.respond(entry.prompt, { kind: 'option', optionId: actions.reject! })
          }
          className="flex-none rounded-full border border-border px-2 py-0.5 text-[10px] text-foreground transition-colors hover:border-ring"
        >
          {t('bots.groups.presenceReject', 'Từ chối')}
        </button>
      ) : null}
    </div>
  )
}

function ApprovalTile({ entries }: { entries: readonly WaitingEntry[] }): React.JSX.Element | null {
  const t = useTranslate()
  useUiLanguageRevision()
  // §4.3: 0 item → ẩn hẳn (presence bar vẫn đếm "0 chờ duyệt").
  if (entries.length === 0) {
    return null
  }
  return (
    <div
      data-testid="approval-tile"
      className="room-rail-card-enter flex w-[330px] flex-none flex-col rounded-xl border border-[color-mix(in_srgb,var(--destructive)_45%,var(--border))] bg-[color-mix(in_srgb,var(--destructive)_6%,var(--card))] p-2 transition-colors hover:border-destructive motion-reduce:transition-none"
    >
      <div className="flex items-center gap-1.5">
        <span className="text-xs font-bold text-destructive">
          {t('bots.groups.presenceNeedsYou', 'Cần bạn duyệt')}
        </span>
        <span className="rounded-full bg-destructive px-1.5 py-0.5 text-[10px] font-semibold text-card">
          {entries.length}
        </span>
        {entries.length > 1 ? (
          <span className="ml-auto flex-none font-mono text-[10px] text-muted-foreground">
            {t('bots.groups.presenceMergedTasks', 'gộp {{count}} task', { count: entries.length })}
          </span>
        ) : null}
      </div>
      <div className="mt-1 flex flex-col">
        {entries.map((entry) => (
          <ApprovalRow key={entry.prompt.itemId} entry={entry} />
        ))}
      </div>
    </div>
  )
}

function SysBlock({
  messages
}: {
  messages: readonly BotGroupMessage[]
}): React.JSX.Element | null {
  const t = useTranslate()
  useUiLanguageRevision()
  const lines = useMemo(() => {
    const coalesced = coalescedSystemLineIds([...messages])
    const kept: (BotGroupSystemLine & { text: string })[] = []
    for (const message of messages) {
      const line = botGroupSystemLine(message)
      if (line && !coalesced.has(line.id)) {
        kept.push({ ...line, text: message.text })
      }
    }
    return kept
  }, [messages])
  const warnNames = useMemo(
    () => new Set(roomLiveProblems(messages).map((problem) => problem.name)),
    [messages]
  )
  const [open, setOpen] = useState(false)
  if (lines.length === 0) {
    return null
  }
  const collapsed = lines.length > SYS_COLLAPSE_AT && !open
  return (
    <section
      data-testid="bot-group-sys-block"
      className="rounded-xl border border-border bg-[color-mix(in_srgb,var(--muted)_45%,var(--background))] p-2"
    >
      <button
        type="button"
        data-testid="sys-block-toggle"
        aria-expanded={!collapsed}
        onClick={() => setOpen(!open)}
        className="text-3xs font-semibold uppercase tracking-wider text-muted-foreground"
      >
        {t('bots.groups.sysBlockTitle', 'Sự kiện hệ thống')} · {lines.length}
      </button>
      {collapsed ? null : (
        <div className="mt-1 flex flex-col">
          {lines.map((line) => (
            <p
              key={line.id}
              data-sys-block-event
              className={cn(
                'truncate font-mono text-[11px] leading-4 text-muted-foreground',
                warnNames.has(line.bot ?? '')
                  ? 'text-[color-mix(in_srgb,var(--destructive)_80%,var(--foreground))]'
                  : null
              )}
            >
              <span className="text-[10px]">{clock(line.at)}</span> · {line.bot ?? ''} {line.text}
            </p>
          ))}
        </div>
      )}
    </section>
  )
}

function PresenceBar({
  seats,
  waiting,
  idleCount,
  problems,
  updatedAt
}: {
  seats: readonly RoomLiveSeat[]
  waiting: readonly WaitingEntry[]
  idleCount: number
  problems: readonly RoomLiveProblem[]
  updatedAt: number
}): React.JSX.Element {
  const t = useTranslate()
  useUiLanguageRevision()
  const shown = seats.slice(0, TILE_MAX)
  const hidden = seats.length - shown.length
  const [open, setOpen] = useState(false)
  return (
    <div
      data-testid="bot-group-presence-bar"
      className="flex flex-col gap-2 border-b border-border px-3 py-2"
    >
      <div className="scrollbar-sleek flex gap-2.5 overflow-x-auto">
        <ApprovalTile entries={waiting} />
        {shown.map((seat) => (
          <PresenceTile
            key={seat.botId}
            seat={seat}
            blocked={problems.some((problem) => problem.name === seat.name)}
          />
        ))}
        {hidden > 0 ? (
          <span className="relative flex min-w-20 flex-1 items-center justify-center">
            <button
              type="button"
              data-testid="presence-more"
              aria-expanded={open}
              onClick={() => setOpen(!open)}
              className="rounded-full border border-border px-2 py-1 text-[10px] text-muted-foreground transition-colors hover:border-ring"
            >
              {t('bots.groups.railMore', '+{{count}} đang chạy', { count: hidden })}
            </button>
            {open ? (
              <span
                data-testid="presence-more-list"
                className="scrollbar-sleek absolute right-0 top-full z-10 mt-1 flex max-h-40 flex-col overflow-y-auto rounded-xl border border-border bg-card p-2 text-[10px] text-foreground shadow-md"
              >
                {seats.slice(TILE_MAX).map((seat) => (
                  <span key={seat.botId} className="truncate">
                    {seat.name}
                  </span>
                ))}
              </span>
            ) : null}
          </span>
        ) : null}
      </div>
      <div className="flex items-center gap-3 border-t border-border pt-1.5 text-xs text-muted-foreground">
        <span data-testid="presence-live" className="flex items-center gap-1">
          <span aria-hidden className="size-2 rounded-full bg-chart-2" />
          {t('bots.groups.presenceLive', '{{count}} live', { count: seats.length })}
        </span>
        <span data-testid="presence-waiting" className="flex items-center gap-1">
          <span
            aria-hidden
            className={cn(
              'size-2 rounded-full',
              waiting.length > 0 ? 'bg-destructive' : 'border-2 border-muted-foreground'
            )}
          />
          {t('bots.groups.presenceWaiting', '{{count}} chờ duyệt', { count: waiting.length })}
        </span>
        <span data-testid="presence-idle" className="flex items-center gap-1">
          <span aria-hidden className="size-2 rounded-full border-2 border-muted-foreground" />
          {t('bots.groups.presenceIdle', '{{count}} rảnh', { count: idleCount })}
        </span>
        <span className="ml-auto flex-none font-mono text-[10px]">
          {t('bots.groups.presenceUpdatedAt', 'cập nhật {{time}}', { time: clock(updatedAt) })} ·
          sessions
        </span>
      </div>
    </div>
  )
}

// Dải presence đầu room (hook-ships-JSX như room rail — BotGroupChat chỉ tốn
// vài dòng mount; bỏ mount = bỏ hook call cùng lúc).
export function useBotGroupPresenceBar(
  group: BotGroup | undefined,
  bots: readonly Bot[],
  sessions: ReadonlyMap<string, BotGroupSession>,
  messages: readonly BotGroupMessage[],
  isVisible: boolean
): { barEl: React.JSX.Element | null; sysEl: React.JSX.Element | null } {
  const seats = useMemo(
    () =>
      group
        ? roomLiveSeats(
            group.members.map((member) => ({
              botId: member.botId,
              name: botName(bots, group, member.botId),
              working: sessions.get(member.sessionId)?.isWorking ?? false
            })),
            messages
          )
        : [],
    [group, bots, sessions, messages]
  )
  const waiting = useMemo<WaitingEntry[]>(() => {
    if (!group) {
      return []
    }
    return group.members.flatMap((member) => {
      const session = sessions.get(member.sessionId)
      const prompt = session?.prompts[0]
      if (!session || !prompt) {
        return []
      }
      return [
        {
          botId: member.botId,
          name: botName(bots, group, member.botId),
          session,
          prompt
        }
      ]
    })
  }, [group, bots, sessions])
  const idleCount = useMemo(() => {
    if (!group) {
      return 0
    }
    const busy = new Set<string>([
      ...seats.map((seat) => seat.botId),
      ...waiting.map((entry) => entry.botId)
    ])
    return group.members.filter((member) => !busy.has(member.botId)).length
  }, [group, seats, waiting])
  const problems = useMemo(() => roomLiveProblems(messages), [messages])
  const [syncedAt, setSyncedAt] = useState(() => Date.now())
  useEffect(() => setSyncedAt(Date.now()), [messages, seats, waiting])
  return {
    barEl:
      isVisible && group ? (
        <PresenceBar
          seats={seats}
          waiting={waiting}
          idleCount={idleCount}
          problems={problems}
          updatedAt={syncedAt}
        />
      ) : null,
    sysEl: <SysBlock messages={messages} />
  }
}
