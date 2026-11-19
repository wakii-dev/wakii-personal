// Feature Member Card (CEO 19/11) — fixture evidence: RosterSection card 2 dòng
// /6 trường per member (avatar·tên·chức vụ + provider·brief·role) với agents
// map đã load. Render section trực tiếp — không cần api teamChat.
import { defineFixture } from '../../../component-fixtures/component-fixture'
import { RosterSection } from './member-card-section'

const roster = [
  { av: '🔨', nm: 'smith', ti: 'BE Developer' },
  { av: '🧵', nm: 'weaver', ti: 'FE Developer' },
  { av: '👑', nm: 'captain', ti: 'Điều phối (PM)' }
]
const agents = [
  { provider: 'codex', brief: '.claude/agents/be-dev.md', role: 'BE — API, DB, Kafka' },
  { brief: '.claude/agents/fe-dev.md', role: 'FE — UI, components, tests' },
  {}
]

export const memberCard = defineFixture({
  width: 360,
  setup() {
    // RosterSection chỉ render — props thuần, không api.
  },
  render: () => (
    <div className="flex flex-col gap-2 bg-background p-3 text-foreground">
      <RosterSection
        roster={roster}
        agents={agents}
        providerNames={['claude', 'codex', 'gemini']}
        onRoster={() => {}}
        onAgent={() => {}}
        onSave={() => {}}
      />
    </div>
  )
})
