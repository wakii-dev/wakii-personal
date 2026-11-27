// HOI-59 SF-4 — shared autonomy settings form (AutonomyPanel + SettingsDrawer).
// Parity panel.html fillAutonomy: kind segmented + projectId + stateIds (comma
// raw) + maxConcurrent (clamp 1-6 server-side); dirty-guard = local draft state,
// parent quyết khi nào refetch ghi đè (không đè input user chưa lưu).
import { useTranslate } from '@/i18n/use-translate'
import type { TeamChatAutonomySettings } from '../../../../../preload/api/team-chat-api'

export const TASK_SOURCE_KINDS = ['linear', 'jira', 'github-issues', 'github-projects'] as const

export type AutonomyDraft = {
  enabled: boolean
  kind: string
  projectId: string
  stateIdsRaw: string
  maxConcurrent: number
}

export function draftFromSettings(settings: TeamChatAutonomySettings): AutonomyDraft {
  return {
    enabled: settings.enabled,
    kind: settings.taskSource.kind,
    projectId: settings.taskSource.projectId,
    stateIdsRaw: settings.taskSource.stateIds.join(', '),
    maxConcurrent: settings.maxConcurrent
  }
}

/** Whitelist kind + split stateIdsRaw + clamp maxConcurrent — parity autonomySettingsFromInputs.
 *  Fix CEO 19/11: draft mang enabled — Lưu 1 nút lưu TẤT CẢ (checkbox không lọt). */
export function draftToPatch(
  draft: AutonomyDraft,
  extra: Partial<TeamChatAutonomySettings> = {}
): Partial<TeamChatAutonomySettings> {
  const kind = (TASK_SOURCE_KINDS as readonly string[]).includes(draft.kind) ? draft.kind : 'linear'
  const stateIds = draft.stateIdsRaw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
  const maxConcurrent = Math.min(6, Math.max(1, Math.round(draft.maxConcurrent) || 1))
  return {
    enabled: draft.enabled,
    taskSource: { kind, projectId: draft.projectId.trim(), stateIds },
    maxConcurrent,
    ...extra
  }
}

type AutonomyCatalog = {
  projects: { id: string; name: string }[]
  states: { id: string; name: string }[]
}

type AutonomyFormProps = {
  draft: AutonomyDraft
  onDraftChange: (draft: AutonomyDraft) => void
  providers?: { config?: Record<string, unknown>; availability?: Record<string, boolean> }
  /** Catalog từ teamChat:getLinearCatalog — có → select/checkbox; không có → text input cũ. */
  catalog?: AutonomyCatalog | null
  disabled?: boolean
}

export function AutonomyForm({
  draft,
  onDraftChange,
  providers,
  catalog,
  disabled = false
}: AutonomyFormProps): React.JSX.Element {
  const t = useTranslate()
  const providerNames = Object.keys(providers?.config ?? {})
  const available = (name: string): boolean => providers?.availability?.[name] !== false
  const draftStateIds = draft.stateIdsRaw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
  const toggleState = (name: string): void => {
    const next = draftStateIds.includes(name)
      ? draftStateIds.filter((s) => s !== name)
      : [...draftStateIds, name]
    onDraftChange({ ...draft, stateIdsRaw: next.join(', ') })
  }
  return (
    <div className="flex flex-col gap-2 text-xs" data-testid="autonomy-form">
      <div
        className="flex gap-1"
        role="radiogroup"
        aria-label={t('auto.components.right.sidebar.teamChat.autonomy.kind', 'Task source')}
      >
        {TASK_SOURCE_KINDS.map((kind) => (
          <button
            key={kind}
            type="button"
            disabled={disabled}
            role="radio"
            aria-checked={draft.kind === kind}
            onClick={() => onDraftChange({ ...draft, kind })}
            className={`rounded px-2 py-1 ${draft.kind === kind ? 'bg-accent text-accent-foreground' : 'bg-muted'}`}
          >
            {kind}
          </button>
        ))}
      </div>
      <label className="flex flex-col gap-1">
        <span>{t('auto.components.right.sidebar.teamChat.autonomy.project', 'Project ID')}</span>
        {catalog ? (
          <>
            <select
              value={draft.projectId}
              disabled={disabled || catalog.projects.length === 0}
              onChange={(e) => onDraftChange({ ...draft, projectId: e.target.value })}
              className="rounded bg-muted px-2 py-1"
              data-testid="autonomy-project-select"
            >
              <option value="">
                {t(
                  'auto.components.right.sidebar.teamChat.autonomy.projectPlaceholder',
                  '— chọn project —'
                )}
              </option>
              {catalog.projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            {catalog.projects.length === 0 ? (
              <span className="opacity-70" data-testid="autonomy-catalog-hint">
                {t(
                  'auto.components.right.sidebar.teamChat.autonomy.noCatalog',
                  'Không có catalog — kiểm Linear credential'
                )}
              </span>
            ) : null}
          </>
        ) : (
          <input
            value={draft.projectId}
            disabled={disabled}
            onChange={(e) => onDraftChange({ ...draft, projectId: e.target.value })}
            className="rounded bg-muted px-2 py-1"
          />
        )}
      </label>
      {catalog ? (
        <div className="flex flex-col gap-1">
          <span>{t('auto.components.right.sidebar.teamChat.autonomy.stateIds', 'States')}</span>
          {catalog.states.length === 0 ? (
            <span className="opacity-70">
              {t(
                'auto.components.right.sidebar.teamChat.autonomy.noCatalog',
                'Không có catalog — kiểm Linear credential'
              )}
            </span>
          ) : (
            catalog.states.map((s) => (
              <label key={s.id} className="flex items-center gap-1">
                <input
                  type="checkbox"
                  checked={draftStateIds.includes(s.name)}
                  disabled={disabled}
                  onChange={() => toggleState(s.name)}
                  data-testid={`autonomy-state-${s.name}`}
                />
                <span>{s.name}</span>
              </label>
            ))
          )}
        </div>
      ) : (
        <label className="flex flex-col gap-1">
          <span>
            {t(
              'auto.components.right.sidebar.teamChat.autonomy.stateIds',
              'States (comma separated)'
            )}
          </span>
          <input
            value={draft.stateIdsRaw}
            disabled={disabled}
            onChange={(e) => onDraftChange({ ...draft, stateIdsRaw: e.target.value })}
            className="rounded bg-muted px-2 py-1"
          />
        </label>
      )}
      <label className="flex flex-col gap-1">
        <span>
          {t(
            'auto.components.right.sidebar.teamChat.autonomy.maxConcurrent',
            'Max concurrent (1-6)'
          )}
        </span>
        <input
          type="number"
          min={1}
          max={6}
          value={draft.maxConcurrent}
          disabled={disabled}
          onChange={(e) => onDraftChange({ ...draft, maxConcurrent: Number(e.target.value) })}
          className="rounded bg-muted px-2 py-1"
        />
      </label>
      {providerNames.length > 0 ? (
        <div className="flex flex-col gap-1">
          <span>{t('auto.components.right.sidebar.teamChat.autonomy.providers', 'Providers')}</span>
          <div className="flex flex-wrap gap-1">
            {providerNames.map((name) => (
              <span
                key={name}
                className={`rounded px-2 py-0.5 ${available(name) ? 'bg-muted' : 'bg-muted opacity-50'}`}
                title={
                  available(name)
                    ? undefined
                    : t(
                        'auto.components.right.sidebar.teamChat.autonomy.providerNotInstalled',
                        '[not installed]'
                      )
                }
              >
                {available(name)
                  ? name
                  : `${name} ${t('auto.components.right.sidebar.teamChat.autonomy.providerNotInstalled', '[not installed]')}`}
              </span>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  )
}
