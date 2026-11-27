// HOI-69 — popup profile worker khi click tên (room-status chip): 4 số liệu
// hiệu suất aggregate từ team-chat.db qua IPC teamChat:getWorkerProfile
// (lib worker-profile.mjs). Optional-chain seam như getRoomStatus — preload
// cũ chưa có channel → ẩn số, chỉ render khung.
import { useEffect, useState } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import type { TeamChatWorkerProfile } from '../../../../../preload/api/team-chat-api'

const T_ROOT = 'auto.components.right.sidebar.teamChat'

const pctOf = (v: number | null): string => (v === null ? '—' : `${Math.round(v * 100)}%`)
const numOrDash = (v: number | null): string => (v === null ? '—' : String(v))

/** Popup profile: DONE, pass-rate lần đầu, avg time/ticket, violations. */
export function WorkerProfilePopup({
  room,
  name,
  onClose
}: {
  room: string
  name: string
  onClose: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const [profile, setProfile] = useState<TeamChatWorkerProfile | null>(null)
  useEffect(() => {
    let cancelled = false
    void (window.api.teamChat.getWorkerProfile?.({ room, name }) ?? Promise.resolve(null))
      .then((p) => {
        if (!cancelled) {
          setProfile(p)
        }
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [room, name])
  const v = profile?.violations
  return (
    <div
      className="absolute right-2 top-8 z-20 w-60 rounded border border-border bg-background p-3 shadow-md"
      data-testid="worker-profile-popup"
    >
      <div className="mb-1 flex items-center justify-between">
        <span className="text-xs font-medium text-foreground">{name}</span>
        <button
          type="button"
          className="text-[11px] text-muted-foreground hover:text-foreground"
          aria-label={t(`${T_ROOT}.profileClose`, 'Đóng profile')}
          onClick={onClose}
        >
          ✕
        </button>
      </div>
      <div className="flex flex-col gap-0.5 text-[11px] text-muted-foreground">
        <span data-testid="worker-profile-done">
          DONE: <span className="text-foreground">{numOrDash(profile ? profile.done : null)}</span>
        </span>
        <span data-testid="worker-profile-passrate">
          Pass lần đầu: <span className="text-foreground">{pctOf(profile?.passRate ?? null)}</span>
        </span>
        <span data-testid="worker-profile-avg">
          Avg time/ticket:{' '}
          <span className="text-foreground">
            {profile?.avgTicketMinutes === null || profile === null
              ? '—'
              : `${profile.avgTicketMinutes}′`}
          </span>
        </span>
        <span data-testid="worker-profile-violations">
          Vi phạm:{' '}
          <span className="text-foreground">
            {v ? `commit ${v.selfCommit} · ACK ${v.missedAck} · STUCK ${v.stuck}` : '—'}
          </span>
        </span>
      </div>
    </div>
  )
}
