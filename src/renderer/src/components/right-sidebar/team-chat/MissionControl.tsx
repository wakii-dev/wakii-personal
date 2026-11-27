// HOI-59 SF-4 — MissionControl: sumline + pipeline 4 node + poll info + tickets
// badge + empty/error (parity renderMissionControl 8 chức năng — mức core từ
// settings + tickets; health dashboard/PR-wait banner cần seam SF-3 → gap).
import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import type { TeamChatAutonomySettings, TeamChatTicket } from '../../../../../preload/api/team-chat-api'

type MissionControlProps = { room: string }

const STATUS_DOTS: Record<string, string> = {
  queued: '#8b8b93',
  planning: '#8b8b93',
  building: '#6fbfcf',
  review: '#6fbfcf',
  pr_open: '#b79ae0',
  blocked: '#e07a7a'
}

function fmtTime(ms: number): string {
  return new Date(ms).toLocaleTimeString()
}

export function MissionControl({ room }: MissionControlProps): React.JSX.Element {
  const t = useTranslate()
  const [settings, setSettings] = useState<TeamChatAutonomySettings | null>(null)
  const [tickets, setTickets] = useState<TeamChatTicket[]>([])
  // lastPollAt builtin chưa có seam publish (SF-3) — node Linear live hiện luôn false.
  const [lastPollAt] = useState<number | null>(null)
  const roomRef = useRef(room)

  const load = useCallback(async (): Promise<void> => {
    try {
      const [settingsRes, ticketsRes] = await Promise.all([
        window.api.teamChat.getAutonomySettings({ room: roomRef.current }),
        window.api.teamChat.getTickets({ room: roomRef.current })
      ])
      if (settingsRes.ok && settingsRes.settings) setSettings(settingsRes.settings)
      if (ticketsRes.ok) setTickets(ticketsRes.tickets ?? [])
    } catch {
      // polling lỗi — giữ state hiện tại, tick kế thử lại
    }
  }, [])

  useEffect(() => {
    roomRef.current = room
    void load()
    return window.api.teamChat.onTailChanged(() => {
      void load()
    })
  }, [room, load])

  if (!settings) {
    return (
      <div className="p-2 text-xs" data-testid="mission-control">
        {t('auto.components.right.sidebar.teamChat.mission.loading', 'Đang tải mission control…')}
      </div>
    )
  }

  const countBy = (status: string): number => tickets.filter((tk) => (tk.status ?? tk.state) === status).length
  const captainLive = countBy('planning') > 0
  const teamLive = countBy('building') > 0 || countBy('review') > 0
  const prCount = countBy('pr_open')
  const blockedCount = countBy('blocked')
  const off = !settings.enabled
  const lastError = tickets.find((tk) => tk.last_error)?.last_error ?? null

  const nodes: { key: string; label: string; live: boolean }[] = [
    {
      key: 'linear',
      label: t('auto.components.right.sidebar.teamChat.mission.nodeLinear', 'Linear'),
      live: !off && lastPollAt !== null && Date.now() - lastPollAt < 15 * 60_000
    },
    { key: 'captain', label: t('auto.components.right.sidebar.teamChat.mission.nodeCaptain', 'Captain'), live: !off && captainLive },
    { key: 'team', label: t('auto.components.right.sidebar.teamChat.mission.nodeTeam', 'Team'), live: !off && teamLive },
    { key: 'pr', label: t('auto.components.right.sidebar.teamChat.mission.nodePr', 'PR'), live: prCount > 0 }
  ]

  return (
    <div className="flex flex-col gap-2 p-2 text-xs" data-testid="mission-control">
      <div className="font-medium">
        {off
          ? t('auto.components.right.sidebar.teamChat.mission.off', 'Autonomy đang tắt.')
          : `${t('auto.components.right.sidebar.teamChat.mission.sucking', 'Đang hút')} ${(settings.taskSource.stateIds || []).join(', ') || '…'} · ${t('auto.components.right.sidebar.teamChat.mission.from', 'từ')} ${settings.taskSource.projectId || '…'} · ${tickets.length}/${settings.maxConcurrent}`}
      </div>
      <div className="flex items-center gap-2" data-testid="mission-pipeline">
        {nodes.map((node) => (
          <span key={node.key} className="flex items-center gap-1">
            <span
              className="inline-block h-2 w-2 rounded-full"
              style={{ background: node.live ? '#6fbfcf' : 'var(--muted)' }}
              data-testid={`mission-node-${node.key}`}
            />
            {node.label}
          </span>
        ))}
      </div>
      <div className="opacity-70" data-testid="mission-poll-info">
        {off
          ? t('auto.components.right.sidebar.teamChat.mission.pollOff', 'Đợt poll: tắt')
          : lastPollAt !== null
            ? `${t('auto.components.right.sidebar.teamChat.mission.lastPoll', 'Đợt poll trước')} ${fmtTime(lastPollAt)} · +7'`
            : t('auto.components.right.sidebar.teamChat.mission.noPoll', 'chưa có lần poll nào')}
      </div>
      {tickets.length ? (
        <div className="flex flex-col gap-1" data-testid="mission-tickets">
          {tickets.map((ticket, index) => {
            const status = String(ticket.status ?? ticket.state ?? '')
            return (
              <div key={String(ticket.identifier ?? index)} className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1">
                  <span className="inline-block h-2 w-2 rounded-full" style={{ background: STATUS_DOTS[status] ?? 'var(--muted)' }} />
                  <span className="font-medium">{String(ticket.identifier ?? '')}</span>
                  <span className="opacity-80">{String(ticket.title ?? '')}</span>
                </span>
                <span className="opacity-70">{status}</span>
              </div>
            )
          })}
          {prCount > 0 ? (
            <div className="opacity-80">
              {t('auto.components.right.sidebar.teamChat.mission.prWait', 'Hôm nay {{count}} PR chờ merge', { count: prCount })}
            </div>
          ) : null}
          {blockedCount > 0 ? (
            <div style={{ color: 'var(--destructive)' }}>
              {t('auto.components.right.sidebar.teamChat.mission.blocked', '{{count}} việc blocked — cần bạn xem', { count: blockedCount })}
            </div>
          ) : null}
        </div>
      ) : (
        <div className="opacity-60">{t('auto.components.right.sidebar.teamChat.mission.empty', 'Không có việc nào trong dây chuyền.')}</div>
      )}
      {lastError ? (
        <div style={{ color: 'var(--destructive)' }} data-testid="mission-error">
          {t('auto.components.right.sidebar.teamChat.mission.lastError', 'Đợt poll trước gặp lỗi')}: {String(lastError)}
        </div>
      ) : null}
    </div>
  )
}
