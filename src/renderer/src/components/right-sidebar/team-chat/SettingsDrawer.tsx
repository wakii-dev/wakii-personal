// HOI-59 SF-4 — SettingsDrawer: settings autonomy + providers + concurrency
// (parity settings drawer mức core; members/room rows/captain adopt cần seam
// SF-3 → gap liệt trong parity checklist).
import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import type {
  TeamChatAutonomySettings,
  TeamChatLinearCatalog,
  TeamChatProviders
} from '../../../../../preload/api/team-chat-api'
import { AutonomyForm, draftFromSettings, draftToPatch, type AutonomyDraft } from './autonomy-form'
import { BotSeatSection } from './bot-seat-section'
import { RoomMetaSection } from './room-meta-section'
import { SettingsParitySections } from './settings-sections'

type SettingsDrawerProps = { room: string }

export function SettingsDrawer({ room }: SettingsDrawerProps): React.JSX.Element {
  const t = useTranslate()
  const [settings, setSettings] = useState<TeamChatAutonomySettings | null>(null)
  const [draft, setDraft] = useState<AutonomyDraft | null>(null)
  const [providers, setProviders] = useState<TeamChatProviders | null>(null)
  const [catalog, setCatalog] = useState<TeamChatLinearCatalog | null>(null)
  const [dirty, setDirty] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const roomRef = useRef(room)
  const dirtyRef = useRef(dirty)
  dirtyRef.current = dirty

  const load = useCallback(async (): Promise<void> => {
    // Bug 18/11 — settings và providers phải load ĐỘC LẬP: Promise.all gộp làm
    // getProviders reject (seam chết) nuốt luôn settings → tab hiển thị default
    // (unchecked/empty) trong khi kv builtin đã enabled:true; tab autonomy đọc
    // settings riêng nên đúng. Providers chết chỉ mất dòng room-agent.
    try {
      const settingsRes = await window.api.teamChat.getAutonomySettings({ room: roomRef.current })
      if (settingsRes.ok && settingsRes.settings) {
        setSettings(settingsRes.settings)
        // Dirty-guard qua ref — load ổn định identity, không wipe draft user.
        if (!dirtyRef.current) {
          setDraft(draftFromSettings(settingsRes.settings))
        }
      }
    } catch {
      return
    }
    try {
      const providersRes = await window.api.teamChat.getProviders()
      if (providersRes.ok) {
        setProviders(providersRes.providers)
      }
    } catch {
      // providers chết → bỏ qua, chỉ mất dòng room-agent
    }
  }, [])

  useEffect(() => {
    roomRef.current = room
    setDirty(false)
    setSaved(false)
    void load()
  }, [room, load])

  // Catalog select UUID (fix CEO 19/11): không catalog → projectId rơi về text
  // input thô, CEO gõ NAME 'wakii-ade' → engine không match UUID. Fetch 1 lần
  // mount (cache 30' main-side), lỗi → null giữ text input fallback.
  useEffect(() => {
    let cancelled = false
    void (async () => {
      try {
        const res = await window.api.teamChat.getLinearCatalog?.()
        if (!cancelled && res?.ok && res.catalog) {
          setCatalog(res.catalog)
        }
      } catch {
        /* catalog fail — giữ text input fallback */
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  const save = useCallback(async (): Promise<void> => {
    if (!draft) {
      return
    }
    try {
      const res = await window.api.teamChat.setAutonomySettings({
        room,
        patch: draftToPatch(draft)
      })
      if (!res.ok || !res.settings) {
        setError(res.reason ?? 'save failed')
        return
      }
      setSettings(res.settings)
      setDraft(draftFromSettings(res.settings))
      setDirty(false)
      setSaved(true)
      setError(null)
    } catch {
      setError('save failed')
    }
  }, [draft, room])

  if (!settings || !draft) {
    return (
      <div className="p-2 text-xs" data-testid="settings-drawer">
        {t('auto.components.right.sidebar.teamChat.settings.loading', 'Đang tải settings…')}
      </div>
    )
  }

  const roomAgent = providers?.roomAgent?.[room]
  return (
    // min-h-0 + flex-1 + overflow-y-auto — flex child co dưới content thì mới
    // cuộn được (chuỗi flex cha panel đã có min-h-0/overflow-hidden sẵn).
    <div
      className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto scrollbar-sleek p-2 text-xs"
      data-testid="settings-drawer"
    >
      <div className="font-medium">
        {t('auto.components.right.sidebar.teamChat.settings.title', 'Settings')}
      </div>
      <label className="flex items-center gap-2">
        <input
          type="checkbox"
          checked={settings.enabled}
          onChange={(e) => {
            // Sync draft.enabled ngay — Lưu kế tiếp không revert checkbox.
            setDraft((d) => (d ? { ...d, enabled: e.target.checked } : d))
            void (async () => {
              await window.api.teamChat.setAutonomySettings({
                room,
                patch: { enabled: e.target.checked }
              })
              await load()
            })()
          }}
          data-testid="settings-autonomy-enabled"
        />
        <span>
          {t('auto.components.right.sidebar.teamChat.settings.autonomyEnabled', 'Autonomy bật')}
        </span>
      </label>
      <AutonomyForm
        draft={draft}
        onDraftChange={(next) => {
          setDraft(next)
          setDirty(true)
          setSaved(false)
        }}
        providers={providers ?? undefined}
        catalog={catalog}
      />
      <div className="flex items-center justify-between">
        <span className="opacity-70">
          {roomAgent
            ? `${t('auto.components.right.sidebar.teamChat.settings.roomDefaultAgent', 'Default agent')}: ${roomAgent}`
            : t(
                'auto.components.right.sidebar.teamChat.settings.noRoomAgent',
                'Room này không khai default-agent'
              )}
        </span>
        <button
          type="button"
          onClick={() => void save()}
          className="rounded bg-accent px-2 py-1 text-accent-foreground"
          data-testid="settings-save"
        >
          {t('auto.components.right.sidebar.teamChat.settings.save', 'Lưu')}
        </button>
      </div>
      {saved ? (
        <span className="opacity-70">
          {t('auto.components.right.sidebar.teamChat.settings.saved', 'Đã lưu.')}
        </span>
      ) : null}
      {error ? <span style={{ color: 'var(--destructive)' }}>{error}</span> : null}
      <SettingsParitySections room={room} />
      <RoomMetaSection room={room} />
      {/* key=room — room đổi remount, triệt stale reload/assign closure (review P1-1) */}
      <BotSeatSection key={room} room={room} />
    </div>
  )
}
