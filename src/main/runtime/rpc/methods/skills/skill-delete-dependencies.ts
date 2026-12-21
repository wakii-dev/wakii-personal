import { getAppEnvironment } from '../../../../../shared/app-lifecycle/app-environment'
import type { OrcaRuntimeService } from '../../../orca-runtime'
import type { SkillDeleteRequestDependencies } from '../../../../skills/skill-delete/skill-delete-request'

export function skillDeleteDependencies(
  runtime: Pick<OrcaRuntimeService, 'listRepos' | 'resolveSkillDiscoveryProviderRoots'>
): SkillDeleteRequestDependencies {
  return {
    repos: () => runtime.listRepos(),
    resolveProviderRootOverrides: (target) => runtime.resolveSkillDiscoveryProviderRoots(target),
    userDataPath: getAppEnvironment().getPath('userData')
  }
}
