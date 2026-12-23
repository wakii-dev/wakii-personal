// Presentational widgets của TeamChatPanel (move verbatim khi tách ≤300 dòng —
// mockup B chỉ đổi skin MessageItem, các pane này giữ nguyên layout cũ).
import { useMemo } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import { isImeOwnedKeyboardEvent } from '@/lib/text-input/ime/ime-composition-keyboard-event'
import { groupTicketThreads, MessageItem, type TicketThreadItem } from './message-item'
import { FeedCard, TicketChip } from './message-widgets'
import {
  filterRoomsForWorktree,
  roomGroupBadge,
  type TeamChatMessage,
  type TeamChatRoom
} from './room-utils'

const T_ROOT = 'auto.components.right.sidebar.teamChat'

/** Header select room (parity lane lọc theo worktree). */
export function RoomSelectHeader({
  rooms,
  room,
  wtPath,
  onRoomChange
}: {
  rooms: TeamChatRoom[]
  room: string
  wtPath: string | null
  onRoomChange: (room: string) => void
}): React.JSX.Element {
  const t = useTranslate()
  // Badge tên group cho room gắn phòng ban (meta.groupName).
  const groupBadge = useMemo(
    () => roomGroupBadge(filterRoomsForWorktree(rooms, wtPath).find((r) => r.id === room) ?? null),
    [rooms, wtPath, room]
  )
  return (
    <div className="flex items-center gap-2 border-b border-border px-3 py-2">
      <span className="text-xs font-medium text-muted-foreground">
        {t(`${T_ROOT}.room`, 'Room')}
      </span>
      <select
        className="min-w-0 flex-1 rounded bg-background px-2 py-1 text-xs text-foreground"
        value={room}
        onChange={(event) => onRoomChange(event.target.value)}
        aria-label={t(`${T_ROOT}.room`, 'Room')}
      >
        {filterRoomsForWorktree(rooms, wtPath).map((r) => {
          const badge = roomGroupBadge(r)
          return (
            <option key={r.id} value={r.id}>
              {badge ? `${r.id} · ${badge}` : r.id}
            </option>
          )
        })}
        {!filterRoomsForWorktree(rooms, wtPath).some((r) => r.id === room) && (
          <option value={room}>{room}</option>
        )}
      </select>
      {groupBadge ? (
        <span
          className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-2xs text-muted-foreground"
          data-testid="room-group-badge"
        >
          {groupBadge}
        </span>
      ) : null}
    </div>
  )
}

/** Empty-state CTA — worktree focus chưa có room (plugin parity: panel.html:1037-1070).
 *  Panel builtin không render (create room chuyển về worktree flow — Task 6). */
export function WtCtaCard({ onCreateRoom }: { onCreateRoom: () => void }): React.JSX.Element {
  const t = useTranslate()
  return (
    <div className="flex flex-col gap-2 border-b border-border px-3 py-3" data-testid="wt-cta-card">
      <p className="text-xs text-muted-foreground">
        {t(`${T_ROOT}.wtNoRoom`, 'Worktree này chưa có room')}
      </p>
      <button
        type="button"
        className="rounded bg-accent px-3 py-1 text-xs text-accent-foreground"
        onClick={onCreateRoom}
      >
        {t(`${T_ROOT}.createRoom`, 'Tạo room')}
      </button>
    </div>
  )
}

/** Danh sách tin feed/timeline (older prepend + live tail). */
export function ChatMessageList({
  scrollRef,
  onScroll,
  older,
  visible,
  pending,
  mmLivePath,
  onReply
}: {
  scrollRef: React.RefObject<HTMLDivElement | null>
  onScroll: () => void
  older: TeamChatMessage[]
  visible: TeamChatMessage[]
  pending: TeamChatMessage[]
  // Optional sau khi cắt room-status: undefined → mindmap live chip rơi fallback mindmapPathOf.
  mmLivePath?: string | null
  onReply: (text: string) => void
}): React.JSX.Element {
  const t = useTranslate()
  // HOI-61 — thread theo ticket: data-only transform render layer, không đụng DB/worker/IPC.
  const grouped: TicketThreadItem[] = useMemo(
    () => groupTicketThreads([...older, ...visible]),
    [older, visible]
  )
  const mmPath: string | null = mmLivePath ?? null
  return (
    <div
      ref={scrollRef}
      className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto scrollbar-sleek px-3 py-2"
      data-testid="chat-scroll"
      onScroll={onScroll}
    >
      {grouped.map((item, index) =>
        item.type === 'flat' ? (
          <MessageItem
            key={`g-${index}-${item.msg.at}-${item.msg.from}`}
            message={item.msg}
            isPending={pending.includes(item.msg)}
            mmLivePath={mmPath}
            onReply={onReply}
          />
        ) : (
          <div
            className="relative"
            data-testid="ticket-thread-card"
            key={`t-${index}-${item.code}`}
          >
            <FeedCard>
              <div className="flex items-center gap-1.5">
                <TicketChip code={item.code} />
                <span
                  className="text-[10px] text-muted-foreground"
                  data-testid="ticket-thread-count"
                >
                  {item.msgs.length} tin
                </span>
              </div>
              <MessageItem
                message={item.msgs.at(-1) as TeamChatMessage}
                isPending={pending.includes(item.msgs.at(-1) as TeamChatMessage)}
                mmLivePath={mmPath}
                onReply={onReply}
                hideTicketChip
              />
            </FeedCard>
          </div>
        )
      )}
      {!visible.length && !older.length && (
        <p className="text-xs text-muted-foreground">{t(`${T_ROOT}.empty`, 'No messages yet')}</p>
      )}
    </div>
  )
}

/** Composer: textarea IME-guarded + nút send. */
export function ChatComposer({
  draft,
  onDraft,
  onSubmit
}: {
  draft: string
  onDraft: (draft: string) => void
  onSubmit: (event: React.FormEvent<HTMLFormElement>) => void
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <form onSubmit={onSubmit} className="flex items-end gap-2 border-t border-border p-2">
      <textarea
        className="max-h-32 min-h-8 flex-1 resize-none rounded bg-background px-2 py-1 text-xs text-foreground"
        value={draft}
        rows={1}
        placeholder={t(`${T_ROOT}.composerPlaceholder`, 'Message')}
        onChange={(event) => onDraft(event.target.value)}
        onKeyDown={(event) => {
          if (!isImeOwnedKeyboardEvent(event) && event.key === 'Enter' && !event.shiftKey) {
            event.preventDefault()
            ;(event.currentTarget.form as HTMLFormElement).requestSubmit()
          }
        }}
      />
      <button
        type="submit"
        className="rounded bg-accent px-3 py-1 text-xs text-accent-foreground disabled:opacity-50"
        disabled={!draft.trim()}
      >
        {t(`${T_ROOT}.send`, 'Send')}
      </button>
    </form>
  )
}
