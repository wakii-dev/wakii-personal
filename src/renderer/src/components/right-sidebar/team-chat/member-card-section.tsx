// Feature Member Card (CEO 19/11) — RosterSection tách khỏi settings-sections-rows.tsx
// (né max-lines 300) và mở rộng thành card 2 dòng/6 trường per member: dòng 1
// avatar·tên·chức vụ giữ nguyên; dòng 2 = provider select (option đầu rỗng =
// kế thừa mặc định) + brief + role — dữ liệu thuộc agents map (parity
// teamChat.agents trong roster.json mirror), KHÔNG nằm trong RosterMember.
// Feature B SF-3 — dòng 3: hàng tab [SOUL | MEMORY | Lịch sử] khi member có id
// (ghế có home) — mọi dữ liệu qua window.api.teamChat.seat* IPC, renderer
// không đụng file (design 2026-11-21-design-feature-b.md mục 3; token có sẵn,
// 0 hex mới).
import { useState } from 'react'
import { createNonSecureContextUuid } from '../../../../../shared/identifiers/non-secure-context-uuid'
import type {
  TeamChatSeatHistoryRow,
  TeamChatSeatHomeView
} from '../../../../../preload/api/team-chat-api'
import type { RosterMember } from './settings-sections-rows'
export type { RosterMember } from './settings-sections-rows'

export type MemberAgent = { provider?: string; brief?: string; role?: string }

type SeatTab = 'soul' | 'memory' | 'history'
type SeatView = {
  home: TeamChatSeatHomeView | null
  history: TeamChatSeatHistoryRow[]
  soulDraft: string
}

const seatApi = (): {
  seatHome: { get: (args: { seatId: string }) => Promise<TeamChatSeatHomeView | null> }
  seatSoul: { set: (args: { seatId: string; text: string }) => Promise<{ ok: boolean }> }
  seatMemory: {
    forget: (args: { seatId: string; fact: string }) => Promise<{ ok: boolean }>
    undo: (args: { seatId: string; rowId: string }) => Promise<{ ok: boolean }>
    tidy: (args: { seatId: string }) => Promise<{ ok: boolean }>
  }
  seatHistory: { list: (args: { seatId: string }) => Promise<TeamChatSeatHistoryRow[]> }
} => window.api.teamChat

/** Dòng 3 — 1 panel tab của 1 member có id (collapsed mặc định). */
function SeatTabs({ seatId, index }: { seatId: string; index: number }): React.JSX.Element {
  const [tab, setTab] = useState<SeatTab | null>(null)
  const [view, setView] = useState<SeatView>({ home: null, history: [], soulDraft: '' })
  const api = seatApi()

  const applyHome = (home: TeamChatSeatHomeView | null): void =>
    setView((prev) => ({
      home,
      history: prev.history,
      soulDraft: prev.soulDraft || home?.soul || ''
    }))

  const reload = async (which: SeatTab): Promise<void> => {
    const api = seatApi()
    if (which === 'history') {
      const history = await api.seatHistory.list({ seatId })
      setView((prev) => ({ ...prev, history }))
      return
    }
    applyHome(await api.seatHome.get({ seatId }))
  }

  const open = (which: SeatTab): void => {
    setTab(which)
    void reload(which)
  }

  const saveSoul = async (): Promise<void> => {
    await api.seatSoul.set({ seatId, text: view.soulDraft })
    applyHome(await api.seatHome.get({ seatId }))
  }

  const undoLast = async (): Promise<void> => {
    const rows = await api.seatHistory.list({ seatId })
    const row = rows.find((r) => r.undoable)
    if (row) {
      await api.seatMemory.undo({ seatId, rowId: row.id })
    }
    await reload(tab === 'history' ? 'history' : 'memory')
  }

  const home = view.home
  const warn = home?.needsTidy || (home?.count ?? 0) > 160
  const testid = `member-card-tab-${index}`

  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center gap-1">
        {(['soul', 'memory', 'history'] as SeatTab[]).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => open(t)}
            data-testid={`${testid}-${t}`}
            className={`rounded px-2 py-0.5 ${tab === t ? 'bg-accent text-accent-foreground' : 'bg-muted'}`}
          >
            {t === 'soul' ? 'SOUL' : t === 'memory' ? 'MEMORY' : 'Lịch sử'}
            {t === 'memory' && home ? (
              <span
                data-testid="member-memory-gauge"
                className={`ml-1 ${warn ? 'text-warning' : 'text-muted-foreground'}`}
              >
                {home.count}/{home.cap}
              </span>
            ) : null}
          </button>
        ))}
      </div>
      {tab === 'soul' ? (
        <div className="flex flex-col gap-1">
          <textarea
            value={view.soulDraft}
            rows={4}
            onChange={(e) => setView((prev) => ({ ...prev, soulDraft: e.target.value }))}
            className="w-full rounded bg-muted px-1 py-1"
            data-testid="member-soul-text"
            aria-label="SOUL"
          />
          <button
            type="button"
            onClick={() => void saveSoul()}
            className="w-fit rounded bg-accent px-2 py-1 text-accent-foreground"
            data-testid="member-soul-save"
          >
            Lưu SOUL
          </button>
        </div>
      ) : null}
      {tab === 'memory' && home ? (
        <div className="flex flex-col gap-1">
          {home.facts.map((fact, i) => (
            <div key={i} className="flex items-start gap-1" data-testid="member-memory-fact">
              <span className="min-w-0 flex-1 break-words text-muted-foreground">{fact}</span>
              <button
                type="button"
                onClick={() => {
                  void api.seatMemory.forget({ seatId, fact }).then(() => reload('memory'))
                }}
                className="rounded px-1 text-muted-foreground hover:text-foreground"
                data-testid={`member-memory-forget-${i}`}
                aria-label="quên fact"
              >
                ✕
              </button>
            </div>
          ))}
          {home.needsTidy ? (
            <span className="text-warning" data-testid="member-memory-warn">
              ⚠️ cần tidy — 240 dòng
            </span>
          ) : null}
          <div className="flex gap-1">
            <button
              type="button"
              onClick={() => {
                void api.seatMemory.tidy({ seatId }).then(() => reload('memory'))
              }}
              className={`rounded px-2 py-1 ${home.needsTidy ? 'bg-accent text-accent-foreground' : 'bg-muted text-muted-foreground'}`}
              data-testid="member-memory-tidy"
            >
              Tidy
            </button>
            <button
              type="button"
              onClick={() => void undoLast()}
              className="rounded bg-muted px-2 py-1"
              data-testid="member-memory-undo"
            >
              Undo lần trước
            </button>
          </div>
        </div>
      ) : null}
      {tab === 'history' ? (
        <div className="flex flex-col gap-1">
          {view.history.map((row, i) => {
            const added = (row.added ?? []) as unknown[]
            const removed = (row.removed ?? []) as unknown[]
            return (
              <div
                key={row.id}
                className="flex items-center gap-1"
                data-testid="member-history-row"
              >
                <span className="min-w-0 flex-1 break-words text-muted-foreground">
                  {new Date(row.at).toLocaleTimeString()} {row.by?.kind ?? 'host'} ghi
                  {added.length > 0 ? ` +${added.length}` : ''}
                  {removed.length > 0 ? ` -${removed.length}` : ''}
                </span>
                {row.undoable ? (
                  <button
                    type="button"
                    onClick={() => {
                      void api.seatMemory
                        .undo({ seatId, rowId: row.id })
                        .then(() => reload('history'))
                    }}
                    className="rounded px-1 text-muted-foreground hover:text-foreground"
                    data-testid={`member-history-undo-${i}`}
                  >
                    Undo
                  </button>
                ) : null}
              </div>
            )
          })}
          {view.history.length === 0 ? (
            <span className="text-muted-foreground">Chưa có lịch sử</span>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}

/** Section Đội hình — member card 2 dòng + tab seat (SF-3) per member. */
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
          {m.id ? <SeatTabs seatId={m.id} index={i} /> : null}
        </div>
      ))}
      <div className="flex gap-1">
        <button
          type="button"
          onClick={() =>
            onRoster([
              ...roster,
              // seatId sinh 1 lần lúc thêm (rename không đổi — design mục 5.1)
              { av: '👤', nm: '', ti: 'Worker', id: createNonSecureContextUuid(), kind: 'worker' }
            ])
          }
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
