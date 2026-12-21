import type React from 'react'
import type { GlobalSettings } from '../../../../shared/settings/global-settings-types'
import { SettingsSubsectionHeader, SettingsSwitchRow } from './form-controls/SettingsFormControls'
import { translate } from '@/i18n/i18n'

type ExplorerSettingsSectionProps = {
  settings: GlobalSettings
  updateSettings: (updates: Partial<GlobalSettings>) => void
}

/** Explorer behavior settings (SF-2) — deliberately separate from GeneralEditorSettingsSection. */
export function ExplorerSettingsSection({
  settings,
  updateSettings
}: ExplorerSettingsSectionProps): React.JSX.Element {
  return (
    <section className="space-y-4">
      <SettingsSubsectionHeader
        title={translate('fileExplorerPanel.settings.title', 'File Explorer')}
        description={translate(
          'fileExplorerPanel.settings.description',
          'How the file explorer tree behaves.'
        )}
      />
      <SettingsSwitchRow
        label={translate('fileExplorerPanel.settings.autoReveal', 'Auto Reveal Active File')}
        description={translate(
          'fileExplorerPanel.settings.autoRevealDescription',
          'Scroll the explorer to highlight the file open in the editor.'
        )}
        checked={settings.explorerAutoReveal ?? true}
        onChange={() =>
          updateSettings({ explorerAutoReveal: !(settings.explorerAutoReveal ?? true) })
        }
      />
      <SettingsSwitchRow
        label={translate('fileExplorerPanel.settings.compactFolders', 'Compact Folders')}
        description={translate(
          'fileExplorerPanel.settings.compactFoldersDescription',
          'Merge single-child folder chains into one row, like a/b/c.'
        )}
        checked={settings.explorerCompactFolders ?? true}
        onChange={() =>
          updateSettings({ explorerCompactFolders: !(settings.explorerCompactFolders ?? true) })
        }
      />
    </section>
  )
}
