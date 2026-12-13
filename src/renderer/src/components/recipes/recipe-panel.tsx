// Phase B P1 — panel recipe: plan-preview cây step (R2) render TRƯỚC dispatch,
// nút "Chạy" = owner action (mutation qua fence engine-side), run progress theo
// trạng thái từng step (R3). Data: IPC recipe.preview/run/status + push ping —
// renderer KHÔNG poll (B-2). Tokens main.css; màu chỉ cho state.
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import { useUiLanguageRevision } from '@/i18n/use-ui-language-revision'
import { cn } from '@/lib/class-names'
import type {
  RecipeLifecycleStatus,
  RecipePreview,
  RecipePreviewStep,
  RecipeRunStatus,
  RecipeStepRun
} from '../../../../shared/recipes/recipe-wire'

/** Bắt lỗi vắng handler (engine chưa ship) — panel render trạng thái chờ, không vỡ. */
function callApi<T extends { ok: boolean }>(promise: Promise<T> | undefined): Promise<T | null> {
  return promise?.catch(() => null) ?? Promise.resolve(null)
}

const STATUS_PILL: Record<RecipeLifecycleStatus, string> = {
  planning: 'bg-muted text-muted-foreground',
  running: 'bg-agent-working/15 text-agent-working',
  blocked: 'bg-agent-question/15 text-agent-question',
  done: 'bg-status-success-background text-status-success',
  failed: 'bg-destructive/15 text-destructive'
}

function StatusPill({ status }: { status: RecipeLifecycleStatus }): React.JSX.Element {
  const t = useTranslate()
  const label =
    status === 'planning'
      ? t('recipes.statusPlanning', 'Planning')
      : status === 'running'
        ? t('recipes.statusRunning', 'Running')
        : status === 'blocked'
          ? t('recipes.statusBlocked', 'Blocked')
          : status === 'done'
            ? t('recipes.statusDone', 'Done')
            : t('recipes.statusFailed', 'Failed')
  return (
    <span
      data-recipe-status={status}
      className={cn(
        'flex-none rounded-full px-1.5 py-0.5 text-[10px] font-semibold',
        STATUS_PILL[status]
      )}
    >
      {label}
    </span>
  )
}

function PreviewNode({
  step,
  depth
}: {
  step: RecipePreviewStep
  depth: number
}): React.JSX.Element {
  const repeat = step.type === 'repeat'
  return (
    <li className="space-y-1" data-recipe-step={step.stepId} data-recipe-type={step.type}>
      <div
        className={cn(
          'flex min-w-0 items-center gap-1.5 rounded-md border border-border px-2 py-1',
          depth > 0 && 'ml-4'
        )}
      >
        <span className="flex-none rounded bg-muted px-1 py-0.5 font-mono text-[10px] font-semibold text-foreground">
          {step.stepId}
        </span>
        <span className="min-w-0 truncate text-xs text-foreground">{step.agent}</span>
        {repeat ? (
          <span className="flex-none text-[10px] text-muted-foreground">
            ×{step.maxIterations}
            {step.onMaxIterations ? ` · ${step.onMaxIterations}` : ''}
          </span>
        ) : null}
        {step.exitCondition?.containsText ? (
          <span className="ml-auto flex-none truncate font-mono text-[10px] text-muted-foreground">
            until: {step.exitCondition.containsText}
          </span>
        ) : null}
      </div>
      {step.description ? (
        <p className="ml-4 line-clamp-2 text-[11px] leading-4 text-muted-foreground">
          {step.description}
        </p>
      ) : null}
      {step.steps && step.steps.length > 0 ? (
        <ul className="space-y-1">
          {step.steps.map((child) => (
            <PreviewNode key={child.stepId} step={child} depth={depth + 1} />
          ))}
        </ul>
      ) : null}
    </li>
  )
}

function PreviewView({
  preview,
  inputValues,
  onInputChange,
  onRun,
  running,
  inputError
}: {
  preview: RecipePreview
  inputValues: Record<string, string>
  onInputChange: (name: string, value: string) => void
  onRun: () => void
  running: boolean
  inputError: string | null
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <div data-testid="recipe-preview" className="space-y-2">
      <div>
        <div className="text-3xs font-semibold uppercase tracking-wider text-muted-foreground">
          {t('recipes.planPreview', 'Run plan')}
        </div>
        <p className="mt-0.5 text-xs text-foreground">{preview.name}</p>
        {preview.description ? (
          <p className="line-clamp-2 text-[11px] leading-4 text-muted-foreground">
            {preview.description}
          </p>
        ) : null}
      </div>
      <ul className="space-y-1.5">
        {preview.steps.map((step) => (
          <PreviewNode key={step.stepId} step={step} depth={0} />
        ))}
      </ul>
      {preview.requiredInputs && preview.requiredInputs.length > 0 ? (
        <div className="space-y-1.5" data-testid="recipe-inputs">
          {preview.requiredInputs.map((input) => (
            <label key={input.name} className="block space-y-0.5">
              <span className="text-[11px] font-medium text-foreground">{input.name}</span>
              <input
                type="text"
                data-recipe-input={input.name}
                value={inputValues[input.name] ?? ''}
                onChange={(event) => onInputChange(input.name, event.target.value)}
                className="w-full rounded-md border border-border bg-background px-2 py-1 text-xs text-foreground outline-none focus:border-ring"
              />
              {input.description ? (
                <span className="block text-[10px] leading-3.5 text-muted-foreground">
                  {input.description}
                </span>
              ) : null}
            </label>
          ))}
        </div>
      ) : null}
      {inputError ? (
        <p data-testid="recipe-input-error" className="text-[11px] text-destructive">
          {inputError}
        </p>
      ) : null}
      <button
        type="button"
        data-testid="recipe-run-button"
        disabled={running}
        onClick={onRun}
        className="rounded-md border border-border px-2 py-1 text-xs text-foreground hover:bg-accent disabled:opacity-50"
      >
        {t('recipes.runButton', 'Run recipe')}
      </button>
    </div>
  )
}

function ProgressView({ run }: { run: RecipeRunStatus }): React.JSX.Element {
  return (
    <div data-testid="recipe-progress" className="space-y-1.5">
      <div className="flex items-center gap-1.5">
        <span className="text-3xs font-semibold uppercase tracking-wider text-muted-foreground">
          {run.recipeId}
        </span>
        <StatusPill status={run.status} />
      </div>
      {run.steps.map((step) => (
        <StepRunRow key={`${step.stepId}:${step.iteration}`} step={step} />
      ))}
    </div>
  )
}

function StepRunRow({ step }: { step: RecipeStepRun }): React.JSX.Element {
  return (
    <div
      data-recipe-step-run={step.stepId}
      data-recipe-step-status={step.status}
      className="flex min-w-0 items-center gap-1.5 rounded-md border border-border px-2 py-1"
    >
      <span className="flex-none rounded bg-muted px-1 py-0.5 font-mono text-[10px] font-semibold text-foreground">
        {step.stepId}
      </span>
      {step.iteration > 1 ? (
        <span className="flex-none font-mono text-[10px] text-muted-foreground">
          ×{step.iteration}
        </span>
      ) : null}
      <span className="ml-auto flex-none">
        <StatusPill status={step.status} />
      </span>
    </div>
  )
}

/** Panel recipe của 1 recipeId: plan-preview → owner xác nhận → run progress. */
export function RecipePanel({ recipeId }: { recipeId: string }): React.JSX.Element {
  const t = useTranslate()
  useUiLanguageRevision()
  const [preview, setPreview] = useState<RecipePreview | null>(null)
  const [failed, setFailed] = useState(false)
  const [run, setRun] = useState<RecipeRunStatus | null>(null)
  const [starting, setStarting] = useState(false)
  const [inputValues, setInputValues] = useState<Record<string, string>>({})
  const [inputError, setInputError] = useState<string | null>(null)

  // Read-only per-recipe, mount một lần — không poll.
  useEffect(() => {
    let cancelled = false
    void callApi(window.api?.recipe?.preview({ recipeId })).then((result) => {
      if (cancelled) {
        return
      }
      if (result?.ok && result.preview) {
        setPreview(result.preview)
      } else {
        setFailed(true)
      }
    })
    return () => {
      cancelled = true
    }
  }, [recipeId])

  const onInputChange = useCallback((name: string, value: string) => {
    setInputValues((prev) => ({ ...prev, [name]: value }))
  }, [])

  // Push ping → fetch per-run (zero-leak). Không interval.
  useEffect(() => {
    if (!run) {
      return
    }
    const off = window.api?.recipe?.onStatusChanged(() => {
      void callApi(window.api?.recipe?.status({ runId: run.runId })).then((result) => {
        if (result?.ok && result.run) {
          setRun(result.run)
        }
      })
    })
    return () => off?.()
  }, [run])

  const onRun = useCallback(() => {
    const required = preview?.requiredInputs ?? []
    const inputs: Record<string, unknown> = {}
    for (const input of required) {
      const value = (inputValues[input.name] ?? '').trim()
      if (value.length === 0) {
        setInputError(t('recipes.inputsMissing', `Thiếu input: ${input.name}`))
        return
      }
      inputs[input.name] = value
    }
    setInputError(null)
    setStarting(true)
    void callApi(window.api?.recipe?.run({ recipeId, confirmed: true, inputs })).then((result) => {
      setStarting(false)
      if (result?.ok && result.runId) {
        void callApi(window.api?.recipe?.status({ runId: result.runId })).then((status) => {
          if (status?.ok && status.run) {
            setRun(status.run)
          }
        })
      }
    })
  }, [recipeId, preview, inputValues, t])

  const body = useMemo(() => {
    if (run) {
      return <ProgressView run={run} />
    }
    if (preview) {
      return (
        <PreviewView
          preview={preview}
          inputValues={inputValues}
          onInputChange={onInputChange}
          onRun={onRun}
          running={starting}
          inputError={inputError}
        />
      )
    }
    if (failed) {
      return (
        <p className="text-[11px] text-muted-foreground">
          {t('recipes.engineUnavailable', 'Recipe engine chưa sẵn sàng.')}
        </p>
      )
    }
    return (
      <p className="text-[11px] text-muted-foreground">
        {t('recipes.loading', 'Đang đọc recipe…')}
      </p>
    )
  }, [preview, run, starting, failed, inputValues, inputError, onRun, onInputChange, t])

  return (
    <div
      data-testid="recipe-panel"
      data-recipe-id={recipeId}
      className="border-b border-border px-3 py-2"
    >
      {body}
    </div>
  )
}
