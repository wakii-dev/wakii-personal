import type { OrcaHooks } from '../../../../../../shared/workspace-setup/orca-yaml-hook-types'
import type { WorkspaceHookOwner } from '../../../../../../shared/workspace-setup/hooks/workspace-hook-owner'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { useTranslate } from '@/i18n/use-translate'

/**
 * Effective precedence of repo hook settings, three layers: orca.yaml → group → repo.
 * Presence-based: the resolver arbitrates per field with commandSourcePolicy.
 */
export function GroupInheritanceNotice({
  owner,
  yamlHooks
}: {
  owner: WorkspaceHookOwner
  yamlHooks: OrcaHooks | null
}): React.JSX.Element | null {
  const t = useTranslate()
  const group = useAppStoreKey('projectGroups', (groups) =>
    owner.projectGroupId ? groups.find((entry) => entry.id === owner.projectGroupId) : undefined
  )
  const groupSettings = group?.hookSettings
  if (!groupSettings) {
    return null
  }
  const layers = [
    {
      name: t('settings.effective.layer.yaml', 'orca.yaml'),
      set: Boolean(yamlHooks?.scripts.setup?.trim())
    },
    { name: group.name, set: Boolean(groupSettings.scripts.setup?.trim()) },
    {
      name: t('settings.effective.layer.repo', 'Repo này'),
      set: Boolean(owner.hookSettings?.scripts.setup?.trim())
    }
  ]
  return (
    <div
      data-settings-row=""
      className="text-muted-foreground py-2 text-xs"
      title={t(
        'settings.effective.precedenceHelp',
        'Thứ tự ưu tiên mỗi field: orca.yaml → group → repo. Lớp sau đè lớp trước khi lớp sau có giá trị.'
      )}
    >
      {t('settings.effective.precedence', 'Ưu tiên: orca.yaml → {{group}} → repo', {
        group: group.name
      })}
      {layers.some((layer) => layer.set)
        ? ` · ${layers
            .filter((layer) => layer.set)
            .map((layer) => layer.name)
            .join(' · ')}`
        : ''}
    </div>
  )
}
