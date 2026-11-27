// HOI-74 — ghế bot room team-chat: kéo chip bot thả vào ghế = assign (re-drop
// = re-assign) thay CLI 'orca bot seat assign'. Backend RPC bots.seat.* đã có
// (SLICE D, permission workspace) — renderer chỉ gọi, không đụng main process.
// seatId slug ^[a-z0-9-]+$ vì room/seatId nối thành kv key (bot-seat-map.ts).
import { useCallback, useEffect, useState } from 'react'
import type { DragEvent } from 'react'
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import { botHostTarget } from '@/lib/bot-hosts'
import { useHostBots } from '@/lib/bot-catalog'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../../shared/execution-host/execution-host'
import { BOT_SEAT_KEY_PART_PATTERN } from '../../../../../shared/rpc-contract/bots-params'

type SeatRow = { seatId: string; botId: string; botName?: string }

const target = (): ReturnType<typeof botHostTarget> => botHostTarget(LOCAL_EXECUTION_HOST_ID)

export function BotSeatSection({
  room,
  bots
}: {
  room: string
  /**Inject cho test — mặc định đọc catalog store (live). */
  bots?: readonly { id: string; name: string }[]
}): React.JSX.Element {
  const [seats, setSeats] = useState<SeatRow[]>([])
  const [error, setError] = useState('')
  const [newSeatId, setNewSeatId] = useState('')
  // useHostBots = useSyncExternalStore — catalog đổi chip tự cập nhật (review P1-2).
  const storeBots = useHostBots(LOCAL_EXECUTION_HOST_ID)
  const available = bots ?? storeBots

  const reload = useCallback((): void => {
    void callRuntimeRpc<{ seats: SeatRow[] }>(target(), 'bots.seat.list', { room })
      .then((res) => setSeats(res.seats))
      .catch((e: unknown) => setError(String(e)))
  }, [room])

  useEffect(() => {
    setError('')
    setNewSeatId('')
    reload()
  }, [reload])

  const assign = useCallback(
    // onDone chạy SAU khi assign thành công (vd xoá input ghế mới — fail thì giữ
    // lại để user không phải gõ lại, review P2).
    (seatId: string, botId: string, onDone?: () => void): void => {
      setError('')
      void callRuntimeRpc<{ room: string; seatId: string; botId: string }>(
        target(),
        'bots.seat.assign',
        { room, seatId, botId }
      )
        .then(() => {
          if (onDone) {
            onDone()
          }
          reload()
        })
        .catch((e: unknown) => setError(String(e)))
    },
    [reload, room]
  )

  const onDrop = (seatId: string | null): ((e: DragEvent) => void) => {
    return (e) => {
      e.preventDefault()
      const botId = e.dataTransfer.getData('text/bot-id')
      const id = seatId ?? newSeatId.trim()
      if (!botId) {
        return
      }
      if (!id) {
        setError('Nhập seatId trước khi thả vào "ghế mới".')
        return
      }
      if (!BOT_SEAT_KEY_PART_PATTERN.test(id)) {
        setError('seatId chỉ a-z 0-9 và dấu gạch ngang.')
        return
      }
      assign(id, botId, seatId === null ? () => setNewSeatId('') : undefined)
    }
  }

  return (
    <div className="flex flex-col gap-1" data-testid="settings-bot-seats">
      <span className="font-medium">Ghế bot — kéo bot vào ghế để gán</span>
      {seats.map((seat) => (
        <div
          key={seat.seatId}
          onDragOver={(e) => e.preventDefault()}
          onDrop={onDrop(seat.seatId)}
          className="flex items-center gap-1 rounded bg-muted px-1 py-1"
          data-testid={`settings-bot-seat-${seat.seatId}`}
        >
          <span className="min-w-0 flex-1 truncate">
            {seat.seatId} → {seat.botName ?? seat.botId}
          </span>
          <span
            className="opacity-60"
            aria-label="khu vực thả"
            data-testid={`settings-bot-seat-drop-${seat.seatId}`}
          />
        </div>
      ))}
      <div
        onDragOver={(e) => e.preventDefault()}
        onDrop={onDrop(null)}
        className="flex items-center gap-1"
        data-testid="settings-bot-seat-new"
      >
        <input
          value={newSeatId}
          placeholder="seatId mới (vd: forge)"
          onChange={(e) => setNewSeatId(e.target.value)}
          className="w-32 min-w-0 rounded bg-muted px-1 py-1"
          aria-label="seatId mới"
          data-testid="settings-bot-seat-new-input"
        />
        <span className="opacity-60">← thả bot vào đây để tạo ghế</span>
      </div>
      <div className="flex flex-wrap gap-1" data-testid="settings-bot-chips">
        {available.map((bot) => (
          <span
            key={bot.id}
            draggable
            onDragStart={(e) => e.dataTransfer.setData('text/bot-id', bot.id)}
            className="cursor-grab rounded bg-muted px-2 py-1"
            data-testid={`settings-bot-chip-${bot.id}`}
          >
            🤖 {bot.name}
          </span>
        ))}
      </div>
      {error ? (
        <span style={{ color: 'var(--destructive)' }} data-testid="settings-bot-seats-error">
          {error}
        </span>
      ) : null}
    </div>
  )
}
