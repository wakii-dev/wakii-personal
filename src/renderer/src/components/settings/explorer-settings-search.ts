import type { SettingsSearchEntry } from './search/settings-search'
import { createLocalizedCatalog } from '@/i18n/localized-catalog'
import { translate } from '@/i18n/i18n'
import { searchKeywords, translateSearchKeyword } from './search/settings-search-keywords'

export const getExplorerSettingsSearchEntries = createLocalizedCatalog<SettingsSearchEntry[]>(
  () => [
    {
      title: translate('fileExplorerPanel.settings.title', 'File Explorer'),
      description: translate(
        'fileExplorerPanel.settings.description',
        'How the file explorer tree behaves.'
      ),
      keywords: [
        ...translateSearchKeyword('fileExplorerPanel.settings.search.explorer', 'explorer'),
        ...translateSearchKeyword('fileExplorerPanel.settings.search.file', 'file'),
        ...translateSearchKeyword('fileExplorerPanel.settings.search.tree', 'tree')
      ]
    },
    {
      title: translate('fileExplorerPanel.settings.autoReveal', 'Auto Reveal Active File'),
      description: translate(
        'fileExplorerPanel.settings.autoRevealDescription',
        'Scroll the explorer to highlight the file open in the editor.'
      ),
      keywords: [
        ...translateSearchKeyword('fileExplorerPanel.settings.search.reveal', 'reveal'),
        ...searchKeywords(['auto follow', 'scroll'])
      ]
    },
    {
      title: translate('fileExplorerPanel.settings.compactFolders', 'Compact Folders'),
      description: translate(
        'fileExplorerPanel.settings.compactFoldersDescription',
        'Merge single-child folder chains into one row, like a/b/c.'
      ),
      keywords: [
        ...translateSearchKeyword('fileExplorerPanel.settings.search.compact', 'compact'),
        ...translateSearchKeyword('fileExplorerPanel.settings.search.nested', 'nested')
      ]
    }
  ]
)
