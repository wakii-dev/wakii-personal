// Item 6 — C1 mở rộng (room 26c65212): trạng thái TỪNG TASK sống của room —
// Đang làm (xanh + bot chạy) / Chờ (vàng + lý do 1 dòng) / Chặn đỏ (chờ owner).
// Nguồn: read Items tab có sẵn per bot (`useBotItems`, push-fed theo
// bots:changed — P1-4 không poll, không IPC mới, không đụng vùng writer của
// smith). Tối đa 5 dòng, đang-làm trước chờ; click mở item qua openBotItem.
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import { useUiLanguageRevision } from '@/i18n/use-ui-language-revision'
import { cn } from '@/lib/class-names'
import type { BotItem } from '../../../../shared/bots/bot-items'
import { isOpenBotItemStatus } from '../../../../shared/bots/bot-items'
import type { ExecutionHostId } from '../../../../shared/execution-host/execution-host'
import type { Bot } from '../../../../shared/bot-types'
import { openBotItem } from './items/bot-item-open'
import { useBotItems } from './items/use-bot-items'

/** The three live task states the strip shows; Done and hidden statuses stay out. */
export type RoomTaskState = 'working' | 'waiting' | 'needs-you'

const TASK_MAX_ROWS = 5
const TASK_RANK: Record<RoomTaskState, number> = { working: 0, waiting: 1, 'needs-you': 2 }

const cutLine = (text: string, max = 64): string | null => {
  const line = text.split('\n', 1)[0]?.trim() ?? ''
  return line.length > max ? `${line.slice(0, max - 1)}…` : line || null
}

/** One open task of the room: working / waiting (why) / parked on the owner. */
export type RoomTaskRow = {
  key: string
  uid: string
  botId: string
  botName: string
  hostId: ExecutionHostId
  title: string
  state: RoomTaskState
  /** Why it waits: the wait's words, or the Needs-you gist; null when working. */
  reason: string | null
}

/** The task rows one bot's open items say, working first; Done and hidden statuses stay out. */
export function botTaskRows(
  bot: { id: string; name: string; hostId: ExecutionHostId },
  items: readonly BotItem[] | null
): RoomTaskRow[] {
  const rows: RoomTaskRow[] = []
  for (const item of items ?? []) {
    if (!isOpenBotItemStatus(item.status)) {
      continue
    }
    const state: RoomTaskState | null =
      item.status === 'working'
        ? 'working'
        : item.status === 'waiting'
          ? 'waiting'
          : item.status === 'needs_you'
            ? 'needs-you'
            : null
    if (state === null) {
      continue
    }
    rows.push({
      key: `${bot.id}:${item.uid}`,
      uid: item.uid,
      botId: bot.id,
      botName: bot.name,
      hostId: bot.hostId,
      title: item.title,
      state,
      reason:
        state === 'waiting'
          ? cutLine(item.wait?.text ?? '')
          : state === 'needs-you'
            ? cutLine(item.question?.gist ?? '')
            : null
    })
  }
  return rows.sort((a, b) => TASK_RANK[a.state] - TASK_RANK[b.state]).slice(0, TASK_MAX_ROWS)
}

function RoomTaskMember({
  bot,
  onRows
}: {
  bot: Bot
  onRows: (botId: string, rows: RoomTaskRow[]) => void
}): null {
  const { read } = useBotItems(bot)
  const rows = useMemo(() => botTaskRows(bot, read?.items ?? null), [bot, read])
  useEffect(() => onRows(bot.id, rows), [bot.id, rows, onRows])
  return null
}

const TASK_BADGE: Record<RoomTaskState, string> = {
  working: 'bg-status-success-background text-status-success',
  waiting: 'bg-agent-question/15 text-agent-question',
  'needs-you': 'bg-destructive/15 text-destructive'
}

/** The room's live tasks: each open item as one row — badge, title, why it waits — working
 *  first, at most five. A row click opens the item in its own navigation. */
export function BotGroupRoomTasks({
  members
}: {
  members: readonly Bot[]
}): React.JSX.Element | null {
  const t = useTranslate()
  useUiLanguageRevision()
  const [byBot, setByBot] = useState<ReadonlyMap<string, RoomTaskRow[]>>(() => new Map())
  const onRows = useCallback((botId: string, rows: RoomTaskRow[]) => {
    setByBot((current) => {
      const previous = current.get(botId)
      if (
        previous === rows ||
        (previous?.length === rows.length && previous.every((row, index) => row === rows[index]))
      ) {
        return current
      }
      const next = new Map(current)
      next.set(botId, rows)
      return next
    })
  }, [])
  const rows = useMemo(
    () =>
      [...byBot.values()]
        .flat()
        .sort((a, b) => TASK_RANK[a.state] - TASK_RANK[b.state])
        .slice(0, TASK_MAX_ROWS),
    [byBot]
  )
  const label = (state: RoomTaskState): string =>
    state === 'working'
      ? t('bots.groups.taskWorking', 'Working')
      : state === 'waiting'
        ? t('bots.groups.taskWaiting', 'Waiting')
        : t('bots.groups.taskBlocked', 'Blocked')
  if (members.length === 0) {
    return null
  }
  return (
    <>
      {/* Members mount trước rows — read mới có hàng để hiện (read null → rỗng). */}
      {members.map((bot) => (
        <RoomTaskMember key={bot.id} bot={bot} onRows={onRows} />
      ))}
      {rows.length > 0 ? (
        <div
          data-testid="bot-group-room-tasks"
          className="flex flex-wrap items-center gap-x-2 gap-y-1 border-b border-border px-3 py-1.5 text-[11px] leading-4"
        >
          {rows.map((row) => (
            <button
              key={row.key}
              type="button"
              data-room-task-state={row.state}
              className="flex min-w-0 items-center gap-1 rounded px-1 py-0.5 hover:bg-accent"
              onClick={() => openBotItem({ hostId: row.hostId, id: row.botId }, row.uid)}
            >
              <span
                className={cn(
                  'flex-none rounded px-1 py-0.5 text-[10px] font-semibold',
                  TASK_BADGE[row.state]
                )}
              >
                {label(row.state)}
              </span>
              <span className="min-w-0 truncate text-chat-foreground">{row.title}</span>
              {row.reason ? (
                <span className="truncate text-muted-foreground">· {row.reason}</span>
              ) : row.state === 'working' ? (
                <span className="flex-none text-status-success">{row.botName}</span>
              ) : null}
            </button>
          ))}
        </div>
      ) : null}
    </>
  )
}
