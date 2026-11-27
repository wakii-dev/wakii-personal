// HOI-59 SF-4 — TicketsView: bảng tickets read-only qua teamChat:getTickets.
// Refetch theo room đổi + live push tail (parity renderTickets — mức core:
// không ghép history mốc chat, chỉ bảng).
import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import type { TeamChatTicket } from '../../../../../preload/api/team-chat-api'

type TicketsViewProps = { room: string }

export function TicketsView({ room }: TicketsViewProps): React.JSX.Element {
  const t = useTranslate()
  const [tickets, setTickets] = useState<TeamChatTicket[] | null>(null)
  const roomRef = useRef(room)

  const load = useCallback(async (): Promise<void> => {
    try {
      const res = await window.api.teamChat.getTickets({ room: roomRef.current })
      if (res.ok) {
        setTickets(res.tickets ?? [])
      }
    } catch {
      // room unreadable — giữ tickets hiện tại, tick kế thử lại
    }
  }, [])

  useEffect(() => {
    roomRef.current = room
    void load()
    return window.api.teamChat.onTailChanged(() => {
      void load()
    })
  }, [room, load])

  if (tickets === null) {
    return (
      <div className="p-2 text-xs" data-testid="tickets-view">
        {t('auto.components.right.sidebar.teamChat.tickets.loading', 'Đang tải tickets…')}
      </div>
    )
  }
  if (!tickets.length) {
    return (
      <div className="p-2 text-xs opacity-70" data-testid="tickets-view">
        {t('auto.components.right.sidebar.teamChat.tickets.empty', 'Không có ticket nào đang chạy.')}
      </div>
    )
  }
  return (
    <div className="flex flex-col gap-1 p-2 text-xs" data-testid="tickets-view">
      {tickets.map((ticket, index) => (
        <div key={String(ticket.identifier ?? index)} className="rounded bg-muted p-2">
          <div className="flex items-center justify-between gap-2">
            <span className="font-medium">{String(ticket.identifier ?? '')}</span>
            <span className="rounded px-1.5 py-0.5" style={{ background: 'var(--muted)' }}>
              {String(ticket.status ?? ticket.state ?? '')}
            </span>
          </div>
          <div className="opacity-80">{String(ticket.title ?? '')}</div>
          {typeof ticket.attempts === 'number' && ticket.attempts > 0 ? (
            <div className="opacity-60">
              {t('auto.components.right.sidebar.teamChat.tickets.attempts', 'Số lần thử')}: {ticket.attempts}
            </div>
          ) : null}
          {ticket.last_error ? <div className="text-destructive">{String(ticket.last_error)}</div> : null}
          {ticket.pr_url ? (
            <a href={String(ticket.pr_url)} target="_blank" rel="noreferrer" className="text-accent underline">
              PR
            </a>
          ) : null}
        </div>
      ))}
    </div>
  )
}
