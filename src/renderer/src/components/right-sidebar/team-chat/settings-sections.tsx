// Parity settings drawer (CEO 18/11) — container tự load slots team.chat.name/
// roster/settings/workers + teamChat:captainCmd (plugin parity saveSettings/
// panel.html:1915) rồi render các section leaf ở settings-sections-rows.tsx.
// Room meta + room rows ở room-meta-section.tsx.
import { useCallback, useEffect, useState } from 'react'
import {
  CaptainSection,
  OpsSection,
  ProviderSection,
  RosterSection,
  UserSection,
  type AppSettings,
  type RosterMember,
  type WorkerRow
} from './settings-sections-rows'

type AppSettingsState = {
  name: string
  roster: RosterMember[]
  settings: AppSettings
  workers: WorkerRow[]
}

const EMPTY: AppSettingsState = { name: '', roster: [], settings: {}, workers: [] }

export function loadAppSettings(): Promise<AppSettingsState> {
  return window.api.teamChat
    .getAppSettings()
    .then((res) =>
      res.ok
        ? {
            name: res.name ?? '',
            roster: (res.roster ?? []) as RosterMember[],
            settings: (res.settings ?? {}) as AppSettings,
            workers: (res.workers ?? []) as WorkerRow[]
          }
        : EMPTY
    )
    .catch(() => EMPTY)
}

/** Cụm parity sections tự load slots 1 lần + refetch theo room (captain status). */
export function SettingsParitySections({ room }: { room: string }): React.JSX.Element {
  const [app, setApp] = useState<AppSettingsState>(EMPTY)
  const [roomStatus, setRoomStatus] = useState<Record<string, unknown> | null>(null)
  const [providerNames, setProviderNames] = useState<string[]>([])
  const [saved, setSaved] = useState(false)

  const reload = useCallback((): void => {
    void loadAppSettings().then(setApp)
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
        onRoster={(roster) => setApp({ ...app, roster })}
        onSave={() => void save({ roster: app.roster })}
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
