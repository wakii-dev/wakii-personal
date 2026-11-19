// Feature Member Card (CEO 19/11) — RosterSection tách khỏi settings-sections-rows.tsx
// (né max-lines 300) và mở rộng thành card 2 dòng/6 trường per member: dòng 1
// avatar·tên·chức vụ giữ nguyên; dòng 2 = provider select (option đầu rỗng =
// kế thừa mặc định) + brief + role — dữ liệu thuộc agents map (parity
// teamChat.agents trong roster.json mirror), KHÔNG nằm trong RosterMember.
import type { RosterMember } from './settings-sections-rows'
export type { RosterMember } from './settings-sections-rows'

export type MemberAgent = { provider?: string; brief?: string; role?: string }

/** Section Đội hình — member card 2 dòng (plugin parity roster rows + agents). */
export function RosterSection({
  roster,
  agents,
  providerNames,
  onRoster,
  onAgent,
  onSave
}: {
  roster: RosterMember[]
  /** Draft agents song song roster theo index — container map sang key nm lúc Lưu. */
  agents: MemberAgent[]
  providerNames: string[]
  onRoster: (roster: RosterMember[]) => void
  onAgent: (index: number, patch: MemberAgent) => void
  onSave: () => void
}): React.JSX.Element {
  const setRow = (index: number, patch: Partial<RosterMember>): void =>
    onRoster(roster.map((m, i) => (i === index ? { ...m, ...patch } : m)))
  return (
    <div className="flex flex-col gap-1" data-testid="settings-roster">
      <span className="font-medium">Đội hình — avatar · tên thật · chức vụ</span>
      {roster.map((m, i) => (
        <div key={i} className="flex flex-col gap-1">
          <div className="flex items-center gap-1">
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
          <div className="flex items-center gap-1" data-testid={`settings-roster-agent-${i}`}>
            <select
              value={agents[i]?.provider ?? ''}
              onChange={(e) => onAgent(i, { provider: e.target.value })}
              className="w-20 rounded bg-muted px-1 py-1"
              aria-label="provider"
              data-testid={`settings-roster-agent-${i}-provider`}
            >
              <option value="">mặc định</option>
              {providerNames.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
            <input
              value={agents[i]?.brief ?? ''}
              placeholder=".claude/agents/<tên>.md"
              onChange={(e) => onAgent(i, { brief: e.target.value })}
              className="min-w-0 flex-1 rounded bg-muted px-1 py-1"
              aria-label="brief"
              data-testid={`settings-roster-agent-${i}-brief`}
            />
            <input
              value={agents[i]?.role ?? ''}
              placeholder="mô tả vai trò ngắn"
              onChange={(e) => onAgent(i, { role: e.target.value })}
              className="min-w-0 flex-1 rounded bg-muted px-1 py-1"
              aria-label="vai trò"
              data-testid={`settings-roster-agent-${i}-role`}
            />
          </div>
        </div>
      ))}
      <div className="flex gap-1">
        <button
          type="button"
          onClick={() => onRoster([...roster, { av: '👤', nm: '', ti: 'Worker' }])}
          className="w-fit rounded bg-muted px-2 py-1"
          data-testid="settings-roster-add"
        >
          + Thêm worker
        </button>
        <button
          type="button"
          onClick={onSave}
          className="rounded bg-accent px-2 py-1 text-accent-foreground"
          data-testid="settings-roster-save"
        >
          Lưu
        </button>
      </div>
    </div>
  )
}
