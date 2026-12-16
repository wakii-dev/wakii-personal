import type { Store } from '../../persistence/loading-store/store'
import type { OrcaRuntimeService } from '../../runtime/orca-runtime'
import {
  SkillDiscoveryTargetSchema,
  type SkillDiscoveryResult,
  type SkillDiscoveryTarget
} from '../../../shared/skills/discovery/skills'
import {
  BundledSkillAutoUpdateRequestSchema,
  LocalBundledSkillExecuteRequestSchema,
  LocalBundledSkillPlanRequestSchema,
  type BundledSkillInstallResult,
  type BundledSkillPlan
} from '../../../shared/skills/bundled/bundled-skill-plan'
import {
  discoverSkillsOnTarget,
  resolveSkillDiscoveryTarget
} from '../../skills/discovery/skill-discovery-target'
import { unavailableWhileWslDistroStopped } from '../../skills/discovery/skill-discovery-stopped-wsl-roots'
import { runAsWslUserAct, wslDistroForPath } from '../../wsl/filesystem/wsl-unc-access-gate'
import { handleMainWindowSkillIpc } from './skill-ipc-main-window'
import {
  createSkillForAllProviders,
  deleteHomeSkill,
  homeSkillProviderStatus,
  readHomeSkill,
  syncHomeSkill,
  updateHomeSkill,
  updateHomeSkillPlacements,
  type CreateHomeSkillInput,
  type CreateHomeSkillResult,
  type DeleteHomeSkillResult,
  type SyncHomeSkillResult,
  type UpdateHomeSkillResult
} from './skill-create-home'
import type { SkillProviderStatusResult } from '../../../shared/skills/create/skill-create-contract'

export function createSkillDiscovery(store: Store, runtime?: OrcaRuntimeService) {
  const discoverResolved = async (
    resolvedTarget: Awaited<ReturnType<typeof resolveSkillDiscoveryTarget>>,
    refresh: boolean,
    readStoppedWslRootsFor?: 'all' | readonly string[]
  ): Promise<SkillDiscoveryResult> =>
    discoverSkillsOnTarget(resolvedTarget, store.getRepos(), {
      providerRootOverrides: await runtime?.resolveSkillDiscoveryProviderRoots(resolvedTarget),
      refresh,
      ...(readStoppedWslRootsFor ? { readStoppedWslRootsFor } : {})
    })
  // Passive UI mounts discovery, so it must not start a stopped WSL distro.
  const discover = async (target?: SkillDiscoveryTarget): Promise<SkillDiscoveryResult> => {
    const parsedTarget = target ? SkillDiscoveryTargetSchema.parse(target) : undefined
    return unavailableWhileWslDistroStopped(
      async () =>
        discoverResolved(
          await resolveSkillDiscoveryTarget(parsedTarget, { refuseStoppedWslDistro: true }),
          parsedTarget?.refresh === true
        ),
      parsedTarget?.sourceKinds
    )
  }
  // Share is a click on named skills: it may start their distro, as any user act may.
  const discoverForUserAct = async (
    target?: SkillDiscoveryTarget,
    skillDirectories?: readonly string[]
  ): Promise<SkillDiscoveryResult> => {
    const parsedTarget = target ? SkillDiscoveryTargetSchema.parse(target) : undefined
    const resolvedTarget = await resolveSkillDiscoveryTarget(parsedTarget)
    const distro =
      resolvedTarget.kind === 'wsl'
        ? resolvedTarget.distro
        : resolvedTarget.cwd
          ? wslDistroForPath(resolvedTarget.cwd)
          : null
    return runAsWslUserAct(distro, () =>
      // Only the chosen skills' roots may start a stopped distro; without folders, any may.
      discoverResolved(resolvedTarget, parsedTarget?.refresh === true, skillDirectories ?? 'all')
    )
  }

  return { discover, discoverForUserAct }
}

export function registerSkillsHandlers(store: Store, runtime?: OrcaRuntimeService): void {
  const { discover } = createSkillDiscovery(store, runtime)
  handleMainWindowSkillIpc(
    'skills:discover',
    async (_event, target?: SkillDiscoveryTarget): Promise<SkillDiscoveryResult> => discover(target)
  )
  // Create Skill in the merged Skills pane; host-only, no runtime dependency.
  handleMainWindowSkillIpc(
    'skills:createHomeSkill',
    async (_event, input: CreateHomeSkillInput): Promise<CreateHomeSkillResult> =>
      createSkillForAllProviders(input)
  )
  handleMainWindowSkillIpc(
    'skills:homeProviderStatus',
    async (): Promise<SkillProviderStatusResult> => homeSkillProviderStatus()
  )
  handleMainWindowSkillIpc(
    'skills:updateHomeSkill',
    async (
      _event,
      input: {
        name?: unknown
        description?: unknown
        content?: unknown
      }
    ): Promise<UpdateHomeSkillResult> => updateHomeSkill(input)
  )
  handleMainWindowSkillIpc('skills:readHomeSkill', async (_event, input: { name?: unknown }) =>
    readHomeSkill(input)
  )
  handleMainWindowSkillIpc(
    'skills:deleteHomeSkill',
    async (_event, input: { name?: unknown }): Promise<DeleteHomeSkillResult> =>
      deleteHomeSkill(input)
  )
  handleMainWindowSkillIpc(
    'skills:syncHomeSkill',
    async (_event, input: { name?: unknown }): Promise<SyncHomeSkillResult> => syncHomeSkill(input)
  )
  handleMainWindowSkillIpc(
    'skills:updateHomeSkillPlacements',
    async (): Promise<{ ok: true; placed: { name: string; provider: string; status: string }[] }> =>
      updateHomeSkillPlacements()
  )

  if (!runtime) {
    return
  }

  // Local host only; paired hosts plan Orca's skills over RPC.
  handleMainWindowSkillIpc(
    'skills:bundledPlan',
    async (_event, value: unknown): Promise<BundledSkillPlan> =>
      runtime.planLocalBundledSkills(LocalBundledSkillPlanRequestSchema.parse(value ?? {}))
  )
  handleMainWindowSkillIpc(
    'skills:bundledExecute',
    async (_event, value: unknown): Promise<BundledSkillInstallResult> =>
      runtime.executeLocalBundledSkills(LocalBundledSkillExecuteRequestSchema.parse(value))
  )
  handleMainWindowSkillIpc(
    'skills:bundledAutoUpdate',
    async (_event, value: unknown): Promise<BundledSkillInstallResult> =>
      runtime.autoUpdateLocalBundledSkills(BundledSkillAutoUpdateRequestSchema.parse(value))
  )
}
