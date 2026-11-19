// Parity settings drawer (CEO 18/11) — container tự load slots team.chat.name/
// roster/settings/workers/agents + teamChat:captainCmd (plugin parity saveSettings/
// panel.html:1915) rồi render các section leaf: RosterSection (member card 6
// trường, feature 19/11) ở member-card-section.tsx, còn lại settings-sections-rows.tsx.
// Room meta + room rows ở room-meta-section.tsx.
import { useCallback, useEffect, useState } from 'react'
import {
  CaptainSection,
  OpsSection,
  ProviderSection,
  UserSection,
  type AppSettings,
  type RosterMember,
  type WorkerRow
} from './settings-sections-rows'
import { RosterSection, type MemberAgent } from './member-card-section'

type AppSettingsState = {
  name: string
  roster: RosterMember[]
  settings: AppSettings
  workers: WorkerRow[]
  /** Agents map key nm (slot team.chat.agents) — nguồn merge khi Lưu. */
  agentsMap: Record<string, MemberAgent>
}

const EMPTY: AppSettingsState = { name: '', roster: [], settings: {}, workers: [], agentsMap: {} }

export function loadAppSettings(): Promise<AppSettingsState> {
  return window.api.teamChat
    .getAppSettings()
    .then((res) =>
      res.ok
        ? {
            name: res.name ?? '',
            roster: (res.roster ?? []) as RosterMember[],
            settings: (res.settings ?? {}) as AppSettings,
            workers: (res.workers ?? []) as WorkerRow[],
            agentsMap: (res.agents ?? {}) as Record<string, MemberAgent>
          }
        : EMPTY
    )
    .catch(() => EMPTY)
}

/** Cụm parity sections tự load slots 1 lần + refetch theo room (captain status). */
export function SettingsParitySections({ room }: { room: string }): React.JSX.Element {
  const [app, setApp] = useState<AppSettingsState>(EMPTY)
  // Draft agents song song roster theo index — chỉ map sang key nm LÚC SAVE
  // (feature 19/11: đổi nm giữa chừng giữ patch theo index).
  const [agentDraft, setAgentDraft] = useState<MemberAgent[]>([])
  const [roomStatus, setRoomStatus] = useState<Record<string, unknown> | null>(null)
  const [providerNames, setProviderNames] = useState<string[]>([])
  const [saved, setSaved] = useState(false)

  const reload = useCallback((): void => {
    void loadAppSettings().then((loaded) => {
      setApp(loaded)
      setAgentDraft(loaded.roster.map((m) => loaded.agentsMap[m.nm ?? ''] ?? {}))
    })
    void window.api.teamChat
      .getRoomStatus({ room })
      .then(setRoomStatus)
      .catch(() => {})
    void window.api.teamChat
      .getProviders()
      .then((res) => {
        if (res.ok) {
          const cfg = (res.providers as { config?: Record<string, unknown> })?.config ?? {}
          setProviderNames(Object.keys(cfg))
        }
      })
      .catch(() => {})
  }, [room])

  useEffect(() => {
    reload()
  }, [reload])

  const save = useCallback(
    async (patch: {
      name?: string
      roster?: RosterMember[]
      settings?: AppSettings
      agents?: Record<string, MemberAgent>
    }): Promise<void> => {
      try {
        const res = await window.api.teamChat.setAppSettings(patch)
        if (res.ok) {
          setSaved(true)
          window.setTimeout(() => setSaved(false), 2000)
        }
      } catch {
        // save fail → giữ dirty, im lặng như các save khác
      }
    },
    []
  )

  const saveRoster = useCallback((): void => {
    // Map draft theo index sang key nm; nm rỗng/whitespace → bỏ khỏi payload;
    // cả 3 trường rỗng → ghi {} THAY entry cũ qua merge-upsert (reset về
    // inherit, FIX-2 P1); key cũ trong agentsMap giữ nguyên (KHÔNG xoá).
    const agentsPatch: Record<string, MemberAgent> = { ...app.agentsMap }
    agentDraft.forEach((a, i) => {
      const nm = (app.roster[i]?.nm ?? '').trim()
      const filled = Object.fromEntries(
        Object.entries({
          provider: (a.provider ?? '').trim(),
          brief: (a.brief ?? '').trim(),
          role: (a.role ?? '').trim()
        }).filter(([, v]) => v)
      )
      if (nm) {
        agentsPatch[nm] = filled
      }
    })
    void save({ roster: app.roster, agents: agentsPatch })
  }, [app.agentsMap, app.roster, agentDraft, save])

  const handleRoster = useCallback(
    (next: RosterMember[]): void => {
      // Giữ draft song song: thêm → đuôi rỗng (inherit); xoá → bỏ draft cùng index.
      setAgentDraft((draft) => {
        if (next.length > draft.length) {
          return [...draft, ...Array.from({ length: next.length - draft.length }, () => ({}))]
        }
        if (next.length < draft.length) {
          const removed = new Set(
            app.roster.map((m, i) => (next.includes(m) ? -1 : i)).filter((i) => i >= 0)
          )
          return draft.filter((_, i) => !removed.has(i))
        }
        return draft
      })
      setApp((prev) => ({ ...prev, roster: next }))
    },
    [app.roster]
  )

  const captain = typeof roomStatus?.captain === 'string' ? roomStatus.captain : null
  const state = typeof roomStatus?.state === 'string' ? roomStatus.state : null

  return (
    <>
      <UserSection
        name={app.name}
        onName={(name) => setApp({ ...app, name })}
        onSave={() => void save({ name: app.name })}
      />
      <RosterSection
        roster={app.roster}
        agents={agentDraft}
        providerNames={providerNames}
        onRoster={handleRoster}
        onAgent={(index, patch) =>
          setAgentDraft((draft) => draft.map((a, i) => (i === index ? { ...a, ...patch } : a)))
        }
        onSave={saveRoster}
      />
      <CaptainSection
        captain={captain}
        state={state}
        onCmd={(action, pane) =>
          window.api.teamChat.captainCmd({ action, room, pane }).then(() => reload())
        }
      />
      <OpsSection
        settings={app.settings}
        providerNames={providerNames}
        onSettings={(settings) => setApp({ ...app, settings })}
        onSave={() => void save({ settings: app.settings })}
      />
      <ProviderSection workers={app.workers} />
      {saved ? <span className="opacity-70">Đã lưu.</span> : null}
    </>
  )
}
