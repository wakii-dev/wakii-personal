import type React from 'react'
import { AlertCircle, CheckCircle2, RefreshCw } from 'lucide-react'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { appStoreActions } from '@/store/actions'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { useTranslate } from '@/i18n/use-translate'

export function RemoteServerUpdateStatusSegment(): React.JSX.Element | null {
  const t = useTranslate()
  const entryMap = useAppStoreKey('remoteServerUpdates')
  const running = useAppStoreKey('remoteServerUpdatesRunning')
  const setDialogOpen = appStoreActions.setRemoteServerUpdateDialogOpen
  const entries = [...entryMap.values()]
  const failed = entries.filter((entry) => entry.phase === 'failed').length
  const updated = entries.filter((entry) => entry.phase === 'updated').length
  const updateCohort = entries.filter((entry) =>
    ['queued', 'checking-update', 'downloading', 'restarting', 'updated', 'failed'].includes(
      entry.phase
    )
  )

  if (!running && failed === 0 && updated === 0) {
    return null
  }

  const segment = running
    ? {
        icon: <RefreshCw className="size-3 animate-spin text-muted-foreground" />,
        label: t(
          'auto.components.status.bar.RemoteServerUpdateStatusSegment.updating',
          'Updating {{value0}}/{{value1}}',
          { value0: updated + failed, value1: updateCohort.length }
        ),
        tooltip: t(
          'auto.components.status.bar.updates.RemoteServerUpdateStatusSegment.7e93aafbbb',
          'Remote Wakii Server updates are in progress'
        )
      }
    : failed > 0
      ? {
          icon: <AlertCircle className="size-3 text-destructive" />,
          label: t(
            'auto.components.status.bar.RemoteServerUpdateStatusSegment.failedCount',
            '{{count}} server updates failed',
            { count: failed, defaultValue_one: '{{count}} server update failed' }
          ),
          tooltip: t(
            'auto.components.status.bar.updates.RemoteServerUpdateStatusSegment.b100d472e8',
            'Open Remote Wakii Server updates to review and retry'
          )
        }
      : {
          icon: <CheckCircle2 className="size-3 text-muted-foreground" />,
          label: t(
            'auto.components.status.bar.RemoteServerUpdateStatusSegment.updatedCount',
            '{{count}} servers updated',
            { count: updated, defaultValue_one: '{{count}} server updated' }
          ),
          tooltip: t(
            'auto.components.status.bar.updates.RemoteServerUpdateStatusSegment.3f2810a57c',
            'Remote Wakii Server updates completed'
          )
        }

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          onClick={() => setDialogOpen(true)}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded px-1 py-0.5 hover:bg-accent/70"
          aria-label={segment.tooltip}
        >
          {segment.icon}
          <span className="text-[11px] tabular-nums">{segment.label}</span>
        </button>
      </TooltipTrigger>
      <TooltipContent side="top" sideOffset={6}>
        {segment.tooltip}
      </TooltipContent>
    </Tooltip>
  )
}
