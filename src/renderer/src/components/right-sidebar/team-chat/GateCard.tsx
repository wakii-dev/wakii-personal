// Gate card — duyệt plan ngay trong room; resolve qua portal (webview login lần đầu).
import { useEffect, useState } from 'react'
import { useTranslate } from '@/i18n/use-translate'

const T_ROOT = 'auto.components.right.sidebar.teamChat'

export function GateCard({ gateId, onResolved }: { gateId: string; onResolved: () => void }) {
  const t = useTranslate()
  const [status, setStatus] = useState<string>('pending')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    let alive = true
    void window.api.teamChat
      .gateStatus(gateId)
      .then((r) => {
        if (alive) {
          setStatus(r.status)
        }
      })
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [gateId])
  if (status !== 'pending') {
    return null
  }
  const act = async (resolution: 'Duyệt' | 'Từ chối'): Promise<void> => {
    setBusy(true)
    try {
      await window.api.teamChat.gateResolve(gateId, resolution)
      setStatus(resolution === 'Duyệt' ? 'approved' : 'rejected')
      onResolved()
    } catch {
      // lỗi IPC/portal — giữ pending cho lần thử sau
    } finally {
      setBusy(false)
    }
  }
  return (
    <div
      className="flex items-center gap-2 rounded border border-border bg-muted px-3 py-2"
      data-testid={`gate-card-${gateId}`}
    >
      <span className="text-xs text-muted-foreground">
        {t(`${T_ROOT}.gatePending`, '[PLAN] chờ duyệt')} — gate {gateId}
      </span>
      <button
        type="button"
        className="rounded bg-accent px-3 py-1 text-xs text-accent-foreground disabled:opacity-50"
        disabled={busy}
        data-testid={`gate-approve-${gateId}`}
        onClick={() => void act('Duyệt')}
      >
        {t(`${T_ROOT}.gateApprove`, 'Duyệt')}
      </button>
      <button
        type="button"
        className="rounded bg-background px-3 py-1 text-xs text-foreground disabled:opacity-50"
        disabled={busy}
        data-testid={`gate-reject-${gateId}`}
        onClick={() => void act('Từ chối')}
      >
        {t(`${T_ROOT}.gateReject`, 'Từ chối')}
      </button>
    </div>
  )
}
