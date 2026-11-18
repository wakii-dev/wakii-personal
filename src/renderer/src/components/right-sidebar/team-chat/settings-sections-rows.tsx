// Parity settings drawer (CEO 18/11) — các section leaf plugin panel.html mà
// builtin chưa có: Người dùng · Đội hình · Captain · Vận hành · Provider. Tách
// khỏi settings-sections.tsx (max-lines 300); container load slot ở đó.
import { useState } from 'react'
import { displayNameOf } from './room-utils'

export type RosterMember = { av?: string; nm?: string; ti?: string; color?: string }
export type AppSettings = {
  concurrency?: number
  defaultProvider?: string
  autoFollowWorktree?: boolean
}
export type WorkerRow = { live?: boolean; room?: string; name?: string; provider?: string }

/** Section Người dùng — tên Wakii hiển thị khi nhắn (plugin parity ceoName). */
export function UserSection({
  name,
  onName,
  onSave
}: {
  name: string
  onName: (name: string) => void
  onSave: () => void
}): React.JSX.Element {
  return (
    <div className="flex flex-col gap-1" data-testid="settings-user">
      <span className="font-medium">👑 Người dùng</span>
      <label className="flex items-center gap-1">
        <span className="opacity-70">Tên Wakii</span>
        <input
          value={name}
          maxLength={24}
          onChange={(e) => onName(e.target.value)}
          className="min-w-0 flex-1 rounded bg-muted px-2 py-1"
          data-testid="settings-ceo-name"
        />
      </label>
      <button
        type="button"
        onClick={onSave}
        className="w-fit rounded bg-accent px-2 py-1 text-accent-foreground"
      >
        Lưu
      </button>
    </div>
  )
}

/** Section Đội hình — avatar · tên thật · chức vụ (plugin parity roster rows). */
export function RosterSection({
  roster,
  onRoster,
  onSave
}: {
  roster: RosterMember[]
  onRoster: (roster: RosterMember[]) => void
  onSave: () => void
}): React.JSX.Element {
  const setRow = (index: number, patch: Partial<RosterMember>): void =>
    onRoster(roster.map((m, i) => (i === index ? { ...m, ...patch } : m)))
  return (
    <div className="flex flex-col gap-1" data-testid="settings-roster">
      <span className="font-medium">Đội hình — avatar · tên thật · chức vụ</span>
      {roster.map((m, i) => (
        <div key={i} className="flex items-center gap-1">
          <input
            value={m.av ?? ''}
            maxLength={2}
            onChange={(e) => setRow(i, { av: e.target.value })}
            className="w-8 rounded bg-muted px-1 py-1 text-center"
            aria-label="avatar"
          />
          <input
            value={m.nm ?? ''}
            onChange={(e) => setRow(i, { nm: e.target.value })}
            className="w-24 min-w-0 rounded bg-muted px-1 py-1"
            aria-label="tên worker"
          />
          <input
            value={m.ti ?? ''}
            onChange={(e) => setRow(i, { ti: e.target.value })}
            className="min-w-0 flex-1 rounded bg-muted px-1 py-1"
            aria-label="chức vụ"
          />
          <button
            type="button"
            onClick={() => onRoster(roster.filter((_, j) => j !== i))}
            className="rounded px-1 text-muted-foreground hover:text-foreground"
            aria-label="xoá member"
          >
            ✕
          </button>
        </div>
      ))}
      <div className="flex gap-1">
        <button
          type="button"
          onClick={() => onRoster([...roster, { av: '👤', nm: '', ti: 'Worker' }])}
          className="w-fit rounded bg-muted px-2 py-1"
        >
          + Thêm worker
        </button>
        <button
          type="button"
          onClick={onSave}
          className="rounded bg-accent px-2 py-1 text-accent-foreground"
        >
          Lưu
        </button>
      </div>
    </div>
  )
}

/** Section Captain — status + wake/adopt/release (plugin parity panel.html:1915-1929). */
export function CaptainSection({
  captain,
  state,
  onCmd
}: {
  captain: string | null
  state: string | null
  onCmd: (action: 'wake' | 'adopt' | 'release', pane?: string) => void | Promise<unknown>
}): React.JSX.Element {
  const [pane, setPane] = useState('')
  const [note, setNote] = useState<string | null>(null)
  const online = Boolean(captain)
  const run = (action: 'wake' | 'adopt' | 'release', cmdPane?: string) => {
    void Promise.resolve(onCmd(action, cmdPane)).then(
      () => {
        if (action === 'adopt') {
          setNote('đã ghi lệnh adopt, chờ ACK')
        }
      },
      () => {
        if (action === 'adopt') {
          setNote('⚠ ghi lệnh adopt thất bại')
        }
      }
    )
  }
  return (
    <div className="flex flex-col gap-1" data-testid="settings-captain">
      <span className="font-medium">Captain — luôn online</span>
      <span className="opacity-70" data-testid="settings-captain-status">
        {online
          ? `🟢 ${displayNameOf(captain ?? '')}${state ? ` · ${state}` : ''}`
          : '⚪ chưa có captain — bấm 🤝 adopt hoặc 🔔 wake'}
      </span>
      <input
        value={pane}
        placeholder="terminal id (term_…) — dán vào rồi 🤝 adopt"
        onChange={(e) => setPane(e.target.value)}
        className="rounded bg-muted px-2 py-1 font-mono text-[11px]"
        data-testid="settings-captain-pane"
      />
      <div className="flex gap-1">
        <button
          type="button"
          onClick={() => run('wake')}
          className="rounded bg-muted px-2 py-1"
          title="Wake Captain"
        >
          🔔 Wake
        </button>
        <button
          type="button"
          disabled={!pane.trim()}
          onClick={() => run('adopt', pane.trim())}
          className="rounded bg-muted px-2 py-1 disabled:opacity-45"
          title="Nhận terminal ở ô trên làm Captain"
          data-testid="settings-captain-adopt"
        >
          🤝 Adopt
        </button>
        <button
          type="button"
          disabled={!online}
          onClick={() => run('release')}
          className="rounded bg-muted px-2 py-1 disabled:opacity-45"
          title="Release Captain"
        >
          🔓 Release
        </button>
      </div>
      {note ? (
        <span className="opacity-70" data-testid="settings-captain-note">
          {note}
        </span>
      ) : null}
    </div>
  )
}

/** Section Vận hành — concurrency + auto-follow + default provider (plugin parity saveSettings). */
export function OpsSection({
  settings,
  providerNames,
  onSettings,
  onSave
}: {
  settings: AppSettings
  providerNames: string[]
  onSettings: (settings: AppSettings) => void
  onSave: () => void
}): React.JSX.Element {
  return (
    <div className="flex flex-col gap-1" data-testid="settings-ops">
      <span className="font-medium">Vận hành</span>
      <label className="flex items-center gap-2">
        <span className="opacity-70">Worker chạy song song tối đa (1-8)</span>
        <input
          type="number"
          min={1}
          max={8}
          value={settings.concurrency ?? 3}
          onChange={(e) => onSettings({ ...settings, concurrency: Number(e.target.value) })}
          className="w-14 rounded bg-muted px-1 py-1"
          data-testid="settings-concurrency"
        />
      </label>
      <label className="flex items-center gap-2">
        <input
          type="checkbox"
          checked={settings.autoFollowWorktree !== false}
          onChange={(e) => onSettings({ ...settings, autoFollowWorktree: e.target.checked })}
        />
        <span className="opacity-70">
          Auto-follow worktree — room tự chuyển theo terminal focus
        </span>
      </label>
      <label className="flex items-center gap-2">
        <span className="opacity-70">Provider mặc định (worker mới)</span>
        <select
          value={settings.defaultProvider ?? 'claude'}
          onChange={(e) => onSettings({ ...settings, defaultProvider: e.target.value })}
          className="rounded bg-muted px-1 py-1"
          data-testid="settings-default-provider"
        >
          {(providerNames.length ? providerNames : ['claude']).map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </select>
      </label>
      <button
        type="button"
        onClick={onSave}
        className="w-fit rounded bg-accent px-2 py-1 text-accent-foreground"
      >
        Lưu
      </button>
    </div>
  )
}

/** Section Provider — worker đang chạy + provider hiện tại (plugin parity providerWorkers). */
export function ProviderSection({ workers }: { workers: WorkerRow[] }): React.JSX.Element {
  const live = workers.filter((w) => w.live)
  return (
    <div className="flex flex-col gap-1" data-testid="settings-workers">
      <span className="font-medium">Provider — CLI chạy worker</span>
      {live.length ? (
        live.map((w, i) => (
          <div key={i} className="flex justify-between gap-1">
            <span className="truncate">
              {w.room ? `#${w.room} · ` : ''}
              {displayNameOf(w.name ?? '')}
            </span>
            <span className="opacity-70">{w.provider}</span>
          </div>
        ))
      ) : (
        <span className="opacity-70">… chưa có worker nào</span>
      )}
    </div>
  )
}
