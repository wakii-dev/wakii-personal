import { getDefaultRepoHookSettings } from '../../shared/workspace-setup/repo-hook-settings-defaults'
import { resolveHookCommandSourcePolicy } from '../../shared/workspace-setup/hooks/hook-command-source-policy'
import type {
  HookCommandSourcePolicy,
  OrcaHooks,
  RepoHookSettings,
  SetupRunPolicy
} from '../../shared/workspace-setup/orca-yaml-hook-types'
import type { WorkspaceHookOwner } from '../../shared/workspace-setup/hooks/workspace-hook-owner'
import { projectGroupFromHookOwner } from '../../shared/workspace-setup/hooks/workspace-hook-owner'
import type { ProjectGroup } from '../../shared/project/groups/project-group-types'

/** Group provides the base, the repo overrides per-field (empty scripts do not shadow). */
export function getEffectiveRepoSettings(
  repo: WorkspaceHookOwner,
  group?: Pick<ProjectGroup, 'hookSettings'> | null
): RepoHookSettings | undefined {
  const resolvedGroup = group === undefined ? projectGroupFromHookOwner(repo) : group
  const repoSettings = repo.hookSettings
  const groupSettings = resolvedGroup?.hookSettings
  if (!groupSettings) {
    return repoSettings
  }
  if (!repoSettings) {
    return groupSettings
  }
  const pickScript = (repoScript: string, groupScript: string | undefined): string =>
    repoScript?.trim() ? repoScript : groupScript || repoScript
  return {
    mode: repoSettings.mode,
    setupRunPolicy: repoSettings.setupRunPolicy ?? groupSettings.setupRunPolicy,
    setupAgentStartupPolicy:
      repoSettings.setupAgentStartupPolicy ?? groupSettings.setupAgentStartupPolicy,
    commandSourcePolicy: repoSettings.commandSourcePolicy ?? groupSettings.commandSourcePolicy,
    scripts: {
      setup: pickScript(repoSettings.scripts.setup, groupSettings.scripts.setup),
      archive: pickScript(repoSettings.scripts.archive, groupSettings.scripts.archive)
    }
  }
}
import type { SetupDecision } from '../../shared/worktree/create-types'
import type { WorktreeDefaultTabsLaunch } from '../../shared/worktree/creation/launch-types'

function getEffectiveHookScript(
  yamlScript: string | undefined,
  localScript: string | undefined,
  policy: HookCommandSourcePolicy
): string | undefined {
  const shared = yamlScript?.trim()
  const local = localScript?.trim()

  if (policy === 'local-only') {
    return local || undefined
  }

  if (policy === 'run-both') {
    return [shared, local].filter(Boolean).join('\n') || undefined
  }

  return shared || undefined
}

function resolveScriptWithGroup(
  yamlScript: string | undefined,
  effectiveLocalScript: string | undefined,
  repoOwnScript: string | undefined,
  rawPolicy: HookCommandSourcePolicy | undefined
): string | undefined {
  const policy = resolveHookCommandSourcePolicy(rawPolicy, {
    hasLocalScript: Boolean(repoOwnScript?.trim())
  })
  const resolved = getEffectiveHookScript(yamlScript, effectiveLocalScript, policy)
  if (resolved) {
    return resolved
  }
  // Nothing came out of yaml arbitration: an inherited group script fills in, unless
  // the repo explicitly pinned shared-only (an opt-out) or set its own script already
  // (repo-level scripts keep the legacy local-only derivation, handled above).
  if (rawPolicy === 'shared-only') {
    return undefined
  }
  return effectiveLocalScript?.trim() || undefined
}

export function getEffectiveHooksFromConfig(
  repo: WorkspaceHookOwner,
  yamlHooks: OrcaHooks | null,
  group?: Pick<ProjectGroup, 'hookSettings'> | null
): OrcaHooks | null {
  const settings = getEffectiveRepoSettings(repo, group)
  const localSetup = settings?.scripts.setup
  const localArchive = settings?.scripts.archive
  const rawPolicy = settings?.commandSourcePolicy
  // The implicit local-only heuristic counts scripts the repo set itself; a script
  // inherited from the group must not silently override the project's orca.yaml.
  const setup = resolveScriptWithGroup(
    yamlHooks?.scripts.setup,
    localSetup,
    repo.hookSettings?.scripts.setup,
    rawPolicy
  )
  const archive = resolveScriptWithGroup(
    yamlHooks?.scripts.archive,
    localArchive,
    repo.hookSettings?.scripts.archive,
    rawPolicy
  )

  if (!setup && !archive) {
    return null
  }

  // The source policy arbitrates between committed orca.yaml and local Settings.
  return {
    scripts: {
      ...(setup ? { setup } : {}),
      ...(archive ? { archive } : {})
    }
  }
}

export function getEffectiveSetupRunPolicy(
  repo: WorkspaceHookOwner,
  group?: Pick<ProjectGroup, 'hookSettings'> | null
): SetupRunPolicy {
  return (
    getEffectiveRepoSettings(repo, group)?.setupRunPolicy ??
    getDefaultRepoHookSettings().setupRunPolicy!
  )
}

export function shouldRunSetupForCreate(
  repo: WorkspaceHookOwner,
  decision: SetupDecision = 'inherit',
  group?: Pick<ProjectGroup, 'hookSettings'> | null
): boolean {
  if (decision === 'run') {
    return true
  }
  if (decision === 'skip') {
    return false
  }

  const policy = getEffectiveSetupRunPolicy(repo, group)
  if (policy === 'ask') {
    throw new Error('Setup decision required for this repository')
  }

  return policy === 'run-by-default'
}

/** Unattended creates (orchestration workers) cannot ask, so only an explicit project skip turns setup off. */
export function resolveUnattendedSetupDecision(
  repo: WorkspaceHookOwner,
  requested?: SetupDecision,
  group?: Pick<ProjectGroup, 'hookSettings'> | null
): Extract<SetupDecision, 'run' | 'skip'> {
  if (requested === 'run' || requested === 'skip') {
    return requested
  }
  return getEffectiveSetupRunPolicy(repo, group) === 'skip-by-default' ? 'skip' : 'run'
}

export function getDefaultTabsLaunch(
  hooks: OrcaHooks | null,
  repo: WorkspaceHookOwner,
  decision: SetupDecision = 'inherit',
  group?: Pick<ProjectGroup, 'hookSettings'> | null
): WorktreeDefaultTabsLaunch | undefined {
  const tabs = hooks?.defaultTabs ?? []
  if (tabs.length === 0) {
    return undefined
  }
  const hasCommands = tabs.some((tab) => Boolean(tab.command?.trim()))
  const settings = getEffectiveRepoSettings(repo, group)
  const sharedCommandPolicy = resolveHookCommandSourcePolicy(settings?.commandSourcePolicy, {
    hasLocalScript: Boolean(settings?.scripts.setup?.trim())
  })
  // Local-only repos may inherit tab styling, but must not run shared commands.
  const canRunSharedCommands = sharedCommandPolicy !== 'local-only'
  const runCommands =
    hasCommands && canRunSharedCommands ? shouldRunSetupForCreate(repo, decision, group) : false
  return { tabs, runCommands }
}
