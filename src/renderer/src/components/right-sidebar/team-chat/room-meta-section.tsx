// Parity settings drawer — Room meta (name/linear/worktree/desc/ticket/plan/files/
// artifacts/mindmap) + room rows (🔒 đóng/mở · 🗑 xoá 2 bước). Plugin parity
// panel.html fillRoomMeta/saveRoomMeta/renderRoomRows; seam roomCmd update|open|close|delete.
import { useCallback, useEffect, useState } from 'react'
import type { TeamChatRoom } from './room-utils'

const META_FIELDS: { key: string; label: string; long?: boolean }[] = [
  { key: 'name', label: 'Tên hiển thị' },
  { key: 'linearIssue', label: 'Linear issue (HOI-18 hoặc URL) — 1 room ↔ 1 issue' },
  { key: 'worktree', label: 'Worktree path' },
  { key: 'description', label: 'Mô tả room', long: true },
  { key: 'ticket', label: 'Ticket (URL hoặc ID)' },
  { key: 'plan', label: 'Plan (các bước / DoD)', long: true },
  { key: 'files', label: 'Files chính (mỗi dòng 1 path)', long: true },
  { key: 'artifacts', label: 'Artifacts (link design, docs…)', long: true },
  { key: 'mindmap', label: 'Mindmap / cấu trúc', long: true }
]

type RoomMeta = Record<string, string>

export function RoomMetaSection({ room }: { room: string }): React.JSX.Element {
  const [rooms, setRooms] = useState<TeamChatRoom[]>([])
  const [meta, setMeta] = useState<RoomMeta>({})
  const [dirty, setDirty] = useState(false)
  const [saved, setSaved] = useState(false)
  const [armed, setArmed] = useState(false)

  const reload = useCallback((): void => {
    void window.api.teamChat
      .getRooms()
      .then((list) => {
        setRooms(list)
        const row = list.find((r) => r.id === room)
        setMeta((row?.meta as RoomMeta) ?? {})
      })
      .catch(() => {})
  }, [room])

  useEffect(() => {
    setDirty(false)
    setSaved(false)
    setArmed(false)
    reload()
  }, [reload])

  const saveMeta = useCallback(async (): Promise<void> => {
    try {
      const res = await window.api.teamChat.roomCmd({ action: 'update', room, meta })
      if (res.ok) {
        setDirty(false)
        setSaved(true)
        window.setTimeout(() => setSaved(false), 2000)
      }
    } catch {
      // save fail → giữ dirty, im lặng như các save khác
    }
  }, [room, meta])

  const roomRow = rooms.find((r) => r.id === room)
  const status = roomRow?.status ?? 'open'

  const sendCmd = useCallback(
    async (action: 'open' | 'close' | 'delete'): Promise<void> => {
      try {
        await window.api.teamChat.roomCmd({ action, room })
        reload()
      } catch {
        // cmd fail → reload bỏ qua, giữ UI hiện tại
      }
    },
    [room, reload]
  )

  return (
    <>
      <div className="flex flex-col gap-1" data-testid="settings-room-meta">
        <span className="font-medium">Room #{room}</span>
        {META_FIELDS.map((f) =>
          f.long ? (
            <label key={f.key} className="flex flex-col gap-0.5">
              <span className="opacity-70">{f.label}</span>
              <textarea
                value={meta[f.key] ?? ''}
                rows={2}
                maxLength={3000}
                onChange={(e) => {
                  setMeta({ ...meta, [f.key]: e.target.value })
                  setDirty(true)
                }}
                className="rounded bg-muted px-2 py-1"
                data-testid={`room-meta-${f.key}`}
              />
            </label>
          ) : (
            <label key={f.key} className="flex flex-col gap-0.5">
              <span className="opacity-70">{f.label}</span>
              <input
                value={meta[f.key] ?? ''}
                maxLength={300}
                onChange={(e) => {
                  setMeta({ ...meta, [f.key]: e.target.value })
                  setDirty(true)
                }}
                className="rounded bg-muted px-2 py-1"
                data-testid={`room-meta-${f.key}`}
              />
            </label>
          )
        )}
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={!dirty}
            onClick={() => void saveMeta()}
            className="w-fit rounded bg-accent px-2 py-1 text-accent-foreground disabled:opacity-45"
            data-testid="settings-room-meta-save"
          >
            💾 Lưu room
          </button>
          {saved ? <span className="opacity-70">Đã lưu — chờ worker ghi rooms.</span> : null}
        </div>
      </div>
      <div className="flex items-center gap-1" data-testid="settings-room-rows">
        <span className="truncate">
          #{room} · {status === 'closed' ? '🔒 đã đóng' : `${roomRow?.msgs ?? 0} tin`}
        </span>
        <button
          type="button"
          onClick={() => void sendCmd(status === 'closed' ? 'open' : 'close')}
          className="rounded bg-muted px-2 py-0.5"
          title={
            status === 'closed' ? 'Mở lại room (giữ lịch sử)' : 'Đóng room — tab mờ, giữ lịch sử'
          }
        >
          {status === 'closed' ? '🔓' : '🔒'}
        </button>
        <button
          type="button"
          onClick={() => {
            if (armed) {
              setArmed(false)
              void sendCmd('delete')
            } else {
              setArmed(true)
              window.setTimeout(() => setArmed(false), 3000)
            }
          }}
          className="rounded bg-muted px-2 py-0.5"
          title="Xoá room + toàn bộ tin (không hoàn tác — bấm 2 lần)"
          data-testid="settings-room-delete"
        >
          {armed ? 'Chắc chắn?' : '🗑'}
        </button>
      </div>
    </>
  )
}
