import { ManageSkillSettingsPane } from '../skills/ManageSkillSettingsPane'
import { ManageAgentsSettingsPane } from '../agents/ManageAgentsSettingsPane'
import { ShareSkillsSettingsPane } from '../skills/sharing/ShareSkillsSettingsPane'
import { SettingsSection } from '../section-layout/SettingsSection'
import type { SettingsRenderContext } from './settings-render-context'
import type { Translate } from '@/i18n/use-translate'
import { translate } from '@/i18n/i18n'

// Company settings sections (task_33da03e5dc3f slice 5) — Manage Skill trước;
// Nhân sự công ty sang Bots view độc lập theo điều chỉnh Wakii 16:13.
export function renderManageSkillSettingsSection(
  context: SettingsRenderContext,
  t: Translate = translate
): React.JSX.Element {
  const { model, navigation, view } = context
  return (
    <SettingsSection
      id="manage-skill"
      title={t('auto.hooks.useSettingsNavigationMetadata.skillsTitle', 'Skills')}
      description={t(
        'auto.hooks.useSettingsNavigationMetadata.manageSkillDescription',
        'Approve the official company skill catalog. Skills turned off cannot be picked by bots.'
      )}
      searchEntries={navigation.getSectionSearchEntries('manage-skill')}
    >
      {view.isSectionMounted('manage-skill') ? <ManageSkillSettingsPane /> : null}
      {view.isSectionMounted('manage-skill') ? (
        <div className="mt-6 border-t border-border/60 pt-5">
          <ShareSkillsSettingsPane hostScope={model.settingsHostScope} />
        </div>
      ) : null}
    </SettingsSection>
  )
}

export function renderManageAgentsSettingsSection(
  context: SettingsRenderContext,
  t: Translate = translate
): React.JSX.Element {
  const { navigation, view } = context
  return (
    <SettingsSection
      id="manage-agents"
      title={t('auto.hooks.useSettingsNavigationMetadata.agentsTitle', 'Agents')}
      description={t(
        'auto.hooks.useSettingsNavigationMetadata.agentsDescription',
        'Create and manage agent definitions on this machine; bundled agents stay read-only.'
      )}
      searchEntries={navigation.getSectionSearchEntries('manage-agents')}
    >
      {view.isSectionMounted('manage-agents') ? <ManageAgentsSettingsPane /> : null}
    </SettingsSection>
  )
}
