// HOI-64 — fixture search filter (evidence ảnh): SearchBar với 3 dropdown
// sender/kind/thời gian + dropdown kết quả đã lọc (sender=system).
import { defineFixture } from '../../../component-fixtures/component-fixture'
import { SearchBar } from './chat-pane-widgets'
import type { TeamChatSearchRow } from '../../../../../preload/api/team-chat-api'

const rows: TeamChatSearchRow[] = [
  {
    id: 1,
    sender: 'system',
    role: 'system',
    kind: 'system',
    text: '🔄 Poll tick ok — 3 room',
    ts: Date.now() - 3_600_000
  },
  {
    id: 2,
    sender: 'system',
    role: 'system',
    kind: 'system',
    text: '⚠ Watchdog: sf-3 pane chết',
    ts: Date.now() - 7_200_000
  }
]

export const searchFilter = defineFixture({
  width: 305,
  render: () => (
    <div className="flex flex-col bg-background">
      <SearchBar
        searchQ="poll"
        onSearch={() => {}}
        searchRows={rows}
        room="orca"
        filters={{ sender: 'system' }}
        onFilters={() => {}}
      />
    </div>
  )
})
