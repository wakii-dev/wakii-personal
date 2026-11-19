// Bug 19/11 — settings drawer CUỘN được: render SettingsDrawer thật (AutonomyForm
// + member cards + room meta) trong wrapper cao có hạn (mimic chuỗi flex cha
// panel: flex flex-col + min-h-0) — nội dung cao hơn viewport → drawer phải
// scrollHeight > clientHeight. Ảnh dark+light = minh chứng container cuộn.
import { defineFixture } from '../../../component-fixtures/component-fixture'
import { SettingsDrawer } from './SettingsDrawer'

const roster = [
  { av: '🔨', nm: 'smith', ti: 'BE Developer' },
  { av: '🧵', nm: 'weaver', ti: 'FE Developer' },
  { av: '👑', nm: 'captain', ti: 'Điều phối (PM)' },
  { av: '🔍', nm: 'scout', ti: 'Researcher' },
  { av: '🛡', nm: 'warden', ti: 'Reviewer' },
  { av: '⚒', nm: 'mason', ti: 'QA Engineer' }
]
// Agents map key nm (slot team.chat.agents) — member card dòng 2
// provider/brief/role; entry rỗng = inherit defaultProvider.
const agents = {
  smith: { provider: 'codex', brief: '.claude/agents/be-dev.md', role: 'BE — API, DB, Kafka' },
  weaver: { brief: '.claude/agents/fe-dev.md', role: 'FE — UI, components, tests' },
  scout: { provider: 'gemini', brief: '.claude/agents/explore.md', role: 'Research' },
  warden: { provider: 'claude', brief: '.claude/agents/code-reviewer.md', role: 'Review' }
}

function scrollDrawerTo(frame: HTMLElement, target: Element | null): void {
  const drawer = frame.querySelector('[data-testid="settings-drawer"]')
  if (!drawer || !target) {
    return
  }
  const top = target.getBoundingClientRect().top - drawer.getBoundingClientRect().top
  drawer.scrollTop = top + drawer.scrollTop - 4
}

// Cuộn tới member cards — thấy card 2 dòng (avatar·tên + provider/brief/role).
export const memberCard = defineFixture({
  width: 360,
  interact: (frame) => {
    scrollDrawerTo(frame, frame.querySelector('[data-testid="settings-roster"]'))
  },
  setup() {
    window.api = {
      ...window.api,
      teamChat: {
        ...window.api.teamChat,
        getAutonomySettings: async () => ({
          ok: true,
          settings: {
            enabled: true,
            taskSource: { kind: 'linear', projectId: 'proj-1', stateIds: ['Todo'] },
            maxConcurrent: 6,
            lastSeenIssueAt: null,
            stallMs: null
          }
        }),
        getProviders: async () => ({
          ok: true,
          providers: {
            config: { claude: {}, codex: {}, gemini: {} },
            availability: { claude: true, codex: true, gemini: true },
            roomAgent: { orca: 'claude' }
          }
        }),
        getLinearCatalog: async () => ({ ok: false, reason: 'no catalog' }),
        getAppSettings: async () => ({
          ok: true,
          name: 'Wakii team',
          roster,
          settings: {},
          workers: [],
          agents
        }),
        setAppSettings: async () => ({ ok: true }),
        getRooms: async () => [
          { id: 'orca', status: 'open', feature: null, run: null, meta: null, msgs: 0, lastAt: 0 }
        ],
        getRoomStatus: async () => null,
        roomCmd: async () => ({ ok: true }),
        captainCmd: async () => ({ ok: true })
      }
    }
  },
  render: () => (
    <div className="flex h-72 min-h-0 flex-col bg-background text-foreground">
      <SettingsDrawer room="orca" />
    </div>
  )
})

// Cuộn xuống đáy — thấy room meta = drawer cuộn thật tới chân nội dung.
export const memberCardBottom = defineFixture({
  width: 360,
  interact: (frame) => {
    const drawer = frame.querySelector('[data-testid="settings-drawer"]')
    if (drawer) {
      drawer.scrollTop = drawer.scrollHeight
    }
  },
  render: memberCard.render
})
