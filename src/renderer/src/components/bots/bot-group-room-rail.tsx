// Room redesign (hướng B — activity rail, spec designer room-redesign-spec.md):
// rail phải của room — thẻ activity SỐNG từng bot đang chạy (duration counter
// tick 30s client-side, không poll: state đến từ push IPC room-live của item 6),
// thẻ verdict review (signature), khối bot rảnh, chỉ báo đang gõ. Data nguồn:
// roomMembersLive + roomLiveProblems + messages lifecycle — không kênh mới.
import { useEffect, useMemo, useState } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import { useUiLanguageRevision } from '@/i18n/use-ui-language-revision'
import { cn } from '@/lib/class-names'
import type { BotGroup, BotGroupMessage } from '../../../../shared/bots/bot-group'
import type { Bot } from '../../../../shared/bot-types'
import { roomLiveSeats } from './bot-group-room-live'
import type { BotGroupSession } from './BotGroupSessionReader'
import { useBotGroupMembers } from './use-bot-group-members'

export type RailMember = {
  name: string
  working: boolean
  doing: string | null
}

const RAIL_MAX_CARDS = 6
const RAIL_TICK_MS = 30_000

/** Thẻ verdict review mới nhất trong room (signature §4): pill theo outcome + mono pill hash. */
export function latestVerdictLine(
  messages: readonly BotGroupMessage[]
): { name: string; outcome: string; text: string; at: number } | null {
  let best: BotGroupMessage | null = null
  for (const message of messages) {
    if (
      message.author.kind === 'system' &&
      message.lifecycle?.stage === 'settled' &&
      message.lifecycle.outcome
    ) {
      if (!best || message.createdAt >= best.createdAt) {
        best = message
      }
    }
  }
  if (!best) {
    return null
  }
  return {
    name: best.author.kind === 'system' ? (best.author.name ?? '') : '',
    outcome: best.lifecycle?.outcome ?? '',
    text: best.text,
    at: best.createdAt
  }
}

/** Hash/path/region mono pill trích từ text verdict (vd `c6446218929..dd1f8017fc5`). */
export function verdictPills(text: string): string[] {
  return [...new Set(text.match(/[0-9a-f]{7,40}(\.\.[0-9a-f]{7,40})?/g) ?? [])].slice(0, 4)
}

const VERDICT_PILL: Record<string, string> = {
  ok: 'bg-status-success-background text-status-success',
  failed: 'bg-destructive/15 text-destructive',
  interrupted: 'bg-agent-question/15 text-agent-question'
}

const VERDICT_LABEL: Record<string, string> = {
  ok: 'PASS',
  failed: 'CHANGES-REQUESTED',
  interrupted: 'INTERRUPTED'
}

function VerdictCard({
  verdict
}: {
  verdict: { name: string; outcome: string; text: string; at: number }
}): React.JSX.Element {
  const pills = useMemo(() => verdictPills(verdict.text), [verdict.text])
  const outcome = VERDICT_PILL[verdict.outcome] ? verdict.outcome : 'ok'
  return (
    <div
      data-testid="room-rail-verdict"
      className="rounded-xl border border-border bg-card p-2 text-card-foreground shadow-xs"
    >
      <div className="flex items-center gap-1.5">
        <span className="text-3xs font-semibold uppercase tracking-wider text-muted-foreground">
          {verdict.name}
        </span>
        <span
          className={cn(
            'flex-none rounded-full px-1.5 py-0.5 text-[10px] font-semibold',
            VERDICT_PILL[outcome]
          )}
        >
          {VERDICT_LABEL[outcome]}
        </span>
      </div>
      <p className="mt-1 line-clamp-3 text-[11px] leading-4 text-foreground">{verdict.text}</p>
      {pills.length > 0 ? (
        <div className="mt-1 flex flex-wrap gap-1">
          {pills.map((pill) => (
            <span
              key={pill}
              className="rounded-full bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground"
            >
              {pill}
            </span>
          ))}
        </div>
      ) : null}
    </div>
  )
}

function RailCard({ member }: { member: RailMember }): React.JSX.Element {
  // Duration: mốc = lần đầu thấy bot working trong phiên rail này (re-mount =
  // re-sync, không cộng dồn mù qua phiên — spec §3.2).
  const [since] = useState(() => Date.now())
  const [now, setNow] = useState(since)
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), RAIL_TICK_MS)
    return () => window.clearInterval(timer)
  }, [])
  const minutes = Math.max(0, Math.round((now - since) / 60_000))
  return (
    <div
      data-testid="room-rail-card"
      className="room-rail-card-enter rounded-xl border border-border bg-card p-2 shadow-xs"
    >
      <div className="flex items-center gap-1.5">
        <span
          aria-hidden
          className="size-1.5 shrink-0 animate-pulse rounded-full bg-agent-working"
        />
        <span className="min-w-0 truncate text-xs font-medium text-foreground">{member.name}</span>
        <span className="ml-auto flex-none font-mono text-[10px] text-muted-foreground">
          {minutes}m
        </span>
      </div>
      {member.doing ? (
        <p className="mt-1 line-clamp-2 font-mono text-[10px] leading-3 text-muted-foreground">
          {member.doing}
        </p>
      ) : null}
      <p className="mt-1 flex items-center gap-1 text-[10px] text-muted-foreground">
        <span aria-hidden className="flex gap-0.5">
          {[0, 1, 2].map((dot) => (
            <span
              key={dot}
              className="room-rail-typing-dot size-1 rounded-full bg-muted-foreground motion-reduce:animate-none"
            />
          ))}
        </span>
        <TypingText />
      </p>
    </div>
  )
}

function TypingText(): React.JSX.Element {
  const t = useTranslate()
  return <span>{t('bots.groups.roomTyping', 'đang gõ…')}</span>
}

/** Rail hoạt động (phải của room): header ĐANG CHẠY, thẻ bot live, verdict card, khối rảnh. */
export function BotGroupRoomRail({
  members,
  messages,
  updatedAt
}: {
  members: readonly RailMember[]
  messages: readonly BotGroupMessage[]
  /** Lần sync room-live gần nhất (epoch ms); null = chưa có đọc nào. */
  updatedAt: number | null
}): React.JSX.Element {
  const t = useTranslate()
  useUiLanguageRevision()
  const working = members.filter((member) => member.working).slice(0, RAIL_MAX_CARDS)
  const hidden = members.filter((member) => member.working).length - working.length
  const idle = members.filter((member) => !member.working)
  const verdict = useMemo(() => latestVerdictLine(messages), [messages])
  const updated =
    updatedAt !== null
      ? t('bots.groups.roomUpdatedAt', 'cập nhật {{time}}', {
          time: new Date(updatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        })
      : null
  return (
    <aside
      data-testid="bot-group-room-rail"
      aria-label={t('bots.groups.railRunning', 'ĐANG CHẠY')}
      className="scrollbar-sleek flex w-72 flex-none flex-col gap-2 overflow-y-auto border-l border-border bg-sidebar px-2.5 py-2"
    >
      <div className="flex items-baseline justify-between">
        <span className="text-3xs font-semibold uppercase tracking-wider text-muted-foreground">
          {t('bots.groups.railRunning', 'ĐANG CHẠY')} · {members.filter((m) => m.working).length}
        </span>
        {updated ? (
          <span className="flex-none text-[10px] text-muted-foreground">{updated}</span>
        ) : null}
      </div>
      {working.map((member) => (
        <RailCard key={member.name} member={member} />
      ))}
      {hidden > 0 ? (
        <span className="text-[10px] text-muted-foreground">
          {t('bots.groups.railMore', '+{{count}} đang chạy', { count: hidden })}
        </span>
      ) : null}
      {verdict ? <VerdictCard verdict={verdict} /> : null}
      {idle.length > 0 ? (
        <p
          className="mt-auto text-[10px] leading-4 text-muted-foreground"
          data-testid="room-rail-idle"
        >
          {t('bots.groups.railIdle', 'Rảnh · chờ giao việc')}:{' '}
          {idle.map((member) => member.name).join(' · ')}
        </p>
      ) : null}
    </aside>
  )
}

// Room rail members state (wiring from ae5e7804820, re-mounted): live seats next to the
// transcript, fed by the room's own data — no poll. The rail JSX ships from this hook so
// dropping the mount from BotGroupChat means dropping the hook call with it.
export function useBotGroupRoomRail(
  group: BotGroup | undefined,
  bots: readonly Bot[],
  sessions: ReadonlyMap<string, BotGroupSession>,
  messages: readonly BotGroupMessage[],
  isVisible: boolean
): { memberBots: readonly Bot[]; working: boolean; railEl: React.JSX.Element | null } {
  const memberBots = useBotGroupMembers(group ?? null)
  const working =
    group?.members.some((member) => sessions.get(member.sessionId)?.isWorking) ?? false
  const seats = useMemo(
    () =>
      group
        ? roomLiveSeats(
            group.members.map((member) => ({
              botId: member.botId,
              name:
                bots.find((bot) => bot.id === member.botId && bot.hostId === group.hostId)?.name ??
                member.botId,
              working: sessions.get(member.sessionId)?.isWorking ?? false
            })),
            messages
          )
        : [],
    [group, bots, sessions, messages]
  )
  const [syncedAt, setSyncedAt] = useState(() => Date.now())
  useEffect(() => setSyncedAt(Date.now()), [messages, seats])
  const railMembers = useMemo(() => {
    if (!group) {
      return []
    }
    return group.members.flatMap((member) => {
      const bot = bots.find((bot) => bot.id === member.botId && bot.hostId === group.hostId)
      if (!bot) {
        return []
      }
      const seat = seats.find((seat) => seat.botId === bot.id)
      return [{ name: bot.name, working: Boolean(seat), doing: seat?.task ?? null }]
    })
  }, [group, bots, seats])
  return {
    memberBots,
    working,
    railEl: isVisible ? (
      <BotGroupRoomRail members={railMembers} messages={messages} updatedAt={syncedAt} />
    ) : null
  }
}
