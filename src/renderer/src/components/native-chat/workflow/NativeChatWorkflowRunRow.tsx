// R2.1a — card workflow run trong timeline chat: fact journal chỉ neo (tên
// recipe, task, room); trạng thái từng bước + gate đọc live per-run qua RPC
// (useRecipeRunCardView). Gate chờ owner → nút Duyệt (owner action, ≡ cờ
// --owner của team-orch). Tokens main.css; màu chỉ lặp lại nghĩa của chữ.
import { useState } from 'react'
import { Check, Circle, Loader2, TriangleAlert, Workflow, X } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/class-names'
import { getIntlLocale } from '@/i18n/i18n'
import { useTranslate } from '@/i18n/use-translate'
import { formatMinutesDuration } from '@/i18n/ui-intl-formatters'
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import type {
  RecipeCardStep,
  RecipeGateApproveResult
} from '../../../../../shared/recipes/recipe-wire'
import type { AgentJournalWorkflowRunItem } from '../../../../../shared/agent-journal-orca-card-items'
import {
  NativeChatCardActions,
  NativeChatCardAvatar,
  NativeChatCardFrame,
  NativeChatCardStatus
} from '../NativeChatCardFrame'
import { useRecipeRunCardView } from './use-recipe-run-card-view'

function StepRow({ step }: { step: RecipeCardStep }): React.JSX.Element {
  return (
    <li
      data-recipe-step={step.stepId}
      data-recipe-step-status={step.status}
      className="flex min-w-0 items-center gap-1.5 text-xs"
    >
      {step.status === 'done' ? (
        <Check className="size-3.5 shrink-0 text-status-success" aria-hidden />
      ) : step.status === 'failed' ? (
        <X className="size-3.5 shrink-0 text-destructive" aria-hidden />
      ) : step.status === 'running' ? (
        <Loader2 className="size-3.5 shrink-0 animate-spin text-muted-foreground" aria-hidden />
      ) : step.status === 'awaiting' ? (
        <TriangleAlert className="size-3.5 shrink-0 text-status-warning-text" aria-hidden />
      ) : (
        <Circle className="size-3.5 shrink-0 text-muted-foreground/60" aria-hidden />
      )}
      <span className="shrink-0 font-medium text-foreground">{step.stepId}</span>
      <span className="min-w-0 truncate text-muted-foreground">
        {step.type === 'gate' ? `· ${step.agent}` : step.agent ? `· ${step.agent}` : null}
        {step.iteration > 1 ? ` · ×${step.iteration}` : ''}
      </span>
      {step.output ? (
        <span className="min-w-0 flex-1 truncate text-right text-muted-foreground/80">
          {step.output}
        </span>
      ) : null}
    </li>
  )
}

/** Card run: trạng thái live của cả run + từng bước; nút Duyệt khi gate chờ owner. */
export function NativeChatWorkflowRunRow({
  item,
  timestamp
}: {
  item: Omit<AgentJournalWorkflowRunItem, 'kind'>
  timestamp?: number
}): React.JSX.Element {
  const t = useTranslate()
  const { view, unreadable, reload } = useRecipeRunCardView(item.runId)
  const [approving, setApproving] = useState(false)

  const approve = (): void => {
    setApproving(true)
    void callRuntimeRpc<RecipeGateApproveResult>(
      { kind: 'local' },
      'recipes.approveGate',
      { runId: item.runId },
      { timeoutMs: 130_000 }
    )
      .then((result) => {
        if (result?.ok) {
          toast.message(t('recipes.card.approved', 'Gate approved.'))
        } else {
          toast.error(
            t('recipes.card.approveFailed', 'Could not approve: {{reason}}', {
              reason: result?.reason ?? 'unknown'
            })
          )
        }
      })
      .catch(() =>
        toast.error(
          t('recipes.card.approveFailed', 'Could not approve: {{reason}}', {
            reason: 'rpc'
          })
        )
      )
      .finally(() => {
        setApproving(false)
        reload()
      })
  }

  const status = view?.status
  const settledCount =
    view?.steps.filter((step) => step.status === 'done' || step.status === 'failed').length ?? 0
  const stepCount = view?.steps.length ?? 0
  const statusNode = unreadable ? (
    <NativeChatCardStatus tone="muted">
      {t('recipes.card.unreadable', 'No longer readable')}
    </NativeChatCardStatus>
  ) : status === 'running' ? (
    <NativeChatCardStatus tone="muted">
      <Loader2 className="size-3 animate-spin" aria-hidden />
      {t('recipes.statusRunning', 'Running')}
    </NativeChatCardStatus>
  ) : status === 'blocked' ? (
    <NativeChatCardStatus tone="warning">
      {t('recipes.card.awaitingYou', 'Waiting for you')}
    </NativeChatCardStatus>
  ) : status === 'done' ? (
    <NativeChatCardStatus tone="success">{t('recipes.statusDone', 'Done')}</NativeChatCardStatus>
  ) : (
    <NativeChatCardStatus tone="muted">{t('recipes.statusFailed', 'Failed')}</NativeChatCardStatus>
  )
  const durationMs =
    view?.finishedAt !== null && view?.finishedAt !== undefined && view
      ? view.finishedAt - view.startedAt
      : null

  return (
    <div
      data-testid="workflow-run-card"
      data-recipe-run={item.runId}
      data-recipe-status={status ?? 'unknown'}
      className="w-full"
    >
      <NativeChatCardFrame
        avatar={
          <NativeChatCardAvatar compact>
            <Workflow className="size-3.5" aria-hidden />
          </NativeChatCardAvatar>
        }
        heading={t('recipes.card.heading', 'Workflow')}
        status={statusNode}
        trailing={
          durationMs !== null ? (
            <span className="text-xs text-muted-foreground">
              {formatMinutesDuration(Math.max(1, Math.round(durationMs / 60_000)))}
            </span>
          ) : timestamp !== undefined ? (
            <span className="text-xs text-muted-foreground">
              {new Date(timestamp).toLocaleTimeString(getIntlLocale(), {
                hour: 'numeric',
                minute: '2-digit'
              })}
            </span>
          ) : null
        }
        title={view?.recipeName ?? item.recipeName}
        label={t('recipes.card.label', 'Workflow run {{name}}', {
          name: view?.recipeName ?? item.recipeName
        })}
        footer={
          view?.gate ? (
            <NativeChatCardActions>
<<<<<<< HEAD
              <Button
                type="button"
                size="xs"
                disabled={approving || status !== 'blocked'}
                onClick={approve}
              >
=======
              <Button type="button" size="xs" disabled={approving} onClick={approve}>
>>>>>>> features/embedded-recipe-r0
                {approving
                  ? t('recipes.card.approving', 'Approving…')
                  : t('recipes.card.approve', 'Approve')}
              </Button>
              {view.gate.stepId ? (
                <span className="text-xs text-muted-foreground">{view.gate.stepId}</span>
              ) : null}
            </NativeChatCardActions>
          ) : undefined
        }
      >
        {view?.task ? (
          <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground [overflow-wrap:anywhere]">
            {view.task}
          </p>
        ) : item.task ? (
          <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground [overflow-wrap:anywhere]">
            {item.task}
          </p>
        ) : null}
        {view ? (
          <ul className="mt-2 flex min-w-0 flex-col gap-1">
            {view.steps.map((step) => (
              <StepRow key={`${step.stepId}:${step.iteration}`} step={step} />
            ))}
          </ul>
        ) : (
          <p className={cn('mt-1 text-xs text-muted-foreground')}>
            {t('recipes.card.loading', 'Đang đọc run…')}
          </p>
        )}
        <p className="mt-1 text-xs text-muted-foreground/80">
          {settledCount}/{stepCount}
          {view?.room ? ` · ${view.room}` : ''}
          {view?.reason ? ` · ${view.reason}` : ''}
        </p>
      </NativeChatCardFrame>
    </div>
  )
}
