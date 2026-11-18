// HOI-59 SF-4 — AutonomyPanel: toggle + countdown 7' + Poll now + form.
// Parity core panel.html autonomy suite (24 chức năng — mức core theo spec):
// toggle enable/disable + countdown MM:SS (7' từ lần poll gần nhất hoặc mốc
// bật trong session) + badge rate-limit + form fields + save giữ lastSeenIssueAt
// (server-side) — catalog/drilldown/search để lane sau (cần seam SF-3).
import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import type {
  TeamChatAutonomySettings,
  TeamChatLinearCatalog
} from '../../../../../preload/api/team-chat-api'
import { AutonomyForm, draftFromSettings, draftToPatch, type AutonomyDraft } from './autonomy-form'

const POLL_INTERVAL_MS = 7 * 60 * 1000

function countdownText(enabled: boolean, fromMs: number | null, now: number): string {
  if (!enabled) {
    return '—'
  }
  if (fromMs === null) {
    return '07:00'
  }
  const remaining = Math.max(0, fromMs + POLL_INTERVAL_MS - now)
  const minutes = Math.floor(remaining / 60000)
  const seconds = Math.floor((remaining % 60000) / 1000)
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
}

type AutonomyPanelProps = { room: string }

export function AutonomyPanel({ room }: AutonomyPanelProps): React.JSX.Element {
  const t = useTranslate()
  const [settings, setSettings] = useState<TeamChatAutonomySettings | null>(null)
  const [draft, setDraft] = useState<AutonomyDraft | null>(null)
  const [catalog, setCatalog] = useState<TeamChatLinearCatalog | null>(null)
  const [dirty, setDirty] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [savedHint, setSavedHint] = useState<string | null>(null)
  const [now, setNow] = useState(() => Date.now())
  const lastPollAtRef = useRef<number | null>(null)
  const enabledAtRef = useRef<number | null>(null)
  const roomRef = useRef(room)
  roomRef.current = room
  const dirtyRef = useRef(dirty)
  dirtyRef.current = dirty

  const load = useCallback(async (): Promise<void> => {
    try {
      const res = await window.api.teamChat.getAutonomySettings({ room: roomRef.current })
      if (!res.ok || !res.settings) {
        return
      }
      // Dirty-guard: không đè draft user đang sửa (parity auDirty) — đọc qua
      // ref để load ổn định identity, effect room-change không re-subscribe.
      if (!dirtyRef.current) {
        setSettings(res.settings)
        setDraft(draftFromSettings(res.settings))
      } else {
        setSettings(res.settings)
      }
    } catch {
      /* settings load fail — giữ state hiện tại */
    }
  }, [])

  useEffect(() => {
    setDirty(false)
    setSettings(null)
    setDraft(null)
    void load()
    // Chỉ re-run theo room — load qua closure ổn định (dirty qua ref).
  }, [room, load])

  // Catalog dropdown: fetch 1 lần mount (main-side cache 30'); lỗi → null giữ text input.
  useEffect(() => {
    let cancelled = false
    void (async () => {
      try {
        const res = await window.api.teamChat.getLinearCatalog?.()
        if (!cancelled && res?.ok && res.catalog) {
          setCatalog(res.catalog)
        }
      } catch {
        /* catalog load fail — giữ text input fallback */
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [])

  const save = useCallback(
    async (patch: Partial<TeamChatAutonomySettings>): Promise<boolean> => {
      try {
        const res = await window.api.teamChat.setAutonomySettings({ room, patch })
        if (!res.ok || !res.settings) {
          setError(res.reason ?? 'save failed')
          return false
        }
        setSettings(res.settings)
        setDraft(draftFromSettings(res.settings))
        setDirty(false)
        setError(null)
        // Fix CEO 19/11 — hint MỌI trường hợp: Lưu thành công phải báo, không
        // phân biệt enabled (im lặng = CEO nghĩ hỏng).
        if (res.settings.enabled) {
          enabledAtRef.current = Date.now()
          setSavedHint(
            t(
              'auto.components.right.sidebar.teamChat.autonomy.savedOn',
              'Đã lưu ON — worker poll ≤7 phút'
            )
          )
        } else {
          enabledAtRef.current = null
          setSavedHint(
            t(
              'auto.components.right.sidebar.teamChat.autonomy.savedOff',
              'Đã lưu — autonomy đang TẮT'
            )
          )
        }
        return true
      } catch {
        setError('save failed')
        return false
      }
    },
    [room, t]
  )

  const onToggle = useCallback(
    (checked: boolean) => {
      setSavedHint(null)
      if (
        checked &&
        !settings?.enabled &&
        (!settings?.taskSource.projectId || !settings?.taskSource.stateIds.length)
      ) {
        setError(
          t(
            'auto.components.right.sidebar.teamChat.autonomy.needScope',
            'Chưa có phạm vi — chọn project + states trước khi bật'
          )
        )
        return // draft không sync — checkbox không nằm lệch server
      }
      // Sync draft TRƯỚC save shortcut: Lưu kế tiếp cũng mang enabled (1 nút
      // lưu tất cả), không revert checkbox người dùng vừa tick.
      setDraft((d) => (d ? { ...d, enabled: checked } : d))
      setDirty(true)
      void save({ enabled: checked })
    },
    [save, settings, t]
  )

  const pollNow = useCallback(async (): Promise<void> => {
    try {
      await window.api.teamChat.pollNow({ room, at: Date.now() })
      lastPollAtRef.current = Date.now()
      setNow(Date.now())
    } catch {
      /* pollNow fail — giữ mốc cũ */
    }
  }, [room])

  if (!settings || !draft) {
    return (
      <div className="p-2 text-xs" data-testid="autonomy-panel">
        {t('auto.components.right.sidebar.teamChat.autonomy.loading', 'Đang tải autonomy…')}
      </div>
    )
  }

  // `now` là state (tick 1s) — tránh Date.now() thô trong render (react purity).
  const countFrom =
    lastPollAtRef.current ?? (settings.enabled ? (enabledAtRef.current ?? now) : null)
  const rateLimit = (settings as TeamChatAutonomySettings & { rateLimit?: { count?: number } })
    .rateLimit
  const rateLimitCount = rateLimit?.count ?? 0

  return (
    <div className="flex flex-col gap-2 p-2 text-xs" data-testid="autonomy-panel">
      <div className="flex items-center justify-between">
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={draft.enabled}
            onChange={(e) => onToggle(e.target.checked)}
            data-testid="autonomy-toggle"
          />
          <span className="font-medium">
            {t('auto.components.right.sidebar.teamChat.autonomy.title', 'Autonomy')}
          </span>
        </label>
        <span className="flex items-center gap-1">
          {rateLimitCount > 0 ? (
            <span className="rounded bg-muted px-1" data-testid="autonomy-rate-limit">
              ⚠{rateLimitCount}
            </span>
          ) : null}
          <span className="tabular-nums" data-testid="autonomy-countdown">
            {countdownText(settings.enabled, countFrom, now)}
          </span>
        </span>
      </div>
      <button
        type="button"
        onClick={() => void pollNow()}
        className="rounded bg-muted px-2 py-1"
        data-testid="autonomy-poll-now"
      >
        {t('auto.components.right.sidebar.teamChat.autonomy.pollNow', 'Poll now')}
      </button>
      <AutonomyForm
        draft={draft}
        onDraftChange={(next) => {
          setDraft(next)
          setDirty(true)
        }}
        disabled={false}
        catalog={catalog}
      />
      <button
        type="button"
        onClick={() => void save(draftToPatch(draft))}
        className="rounded bg-accent px-2 py-1 text-accent-foreground"
        data-testid="autonomy-save"
      >
        {t('auto.components.right.sidebar.teamChat.autonomy.save', 'Lưu')}
      </button>
      {savedHint ? <span className="opacity-70">{savedHint}</span> : null}
      {error ? (
        <span className="text-destructive" data-testid="autonomy-error">
          {error}
        </span>
      ) : null}
    </div>
  )
}
