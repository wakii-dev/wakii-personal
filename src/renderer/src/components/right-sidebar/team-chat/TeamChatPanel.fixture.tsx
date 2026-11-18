// HOI-59 SF-2 — TeamChatPanel fixtures: worktree auto-follow + no-match CTA (parity evidence).
import { defineFixture } from '../../../component-fixtures/component-fixture'
import { TeamChatPanel } from './TeamChatPanel'
import { AutonomyPanel } from './AutonomyPanel'

const tailMessage = (
  over: Partial<{ at: number; from: string; role: string; channel: string; text: string }> = {}
) => ({
  at: 1700000000000,
  from: 'captain',
  role: 'captain',
  channel: 'orca',
  text: '🎯 TRẢ LỜI — DB builtin CÙNG 1 file với plugin, builtin chỉ SELECT sai room',
  ...over
})

const rooms = [
  {
    id: 'general',
    status: 'open',
    feature: null,
    run: null,
    meta: null,
    msgs: 3,
    lastAt: 1700000000000
  },
  {
    id: 'orca',
    status: 'open',
    feature: null,
    run: null,
    meta: { worktree: '/Users/hoi/Desktop/projects/orca' },
    msgs: 2222,
    lastAt: 1700000060000
  },
  {
    id: 'wakii-site',
    status: 'open',
    feature: null,
    run: null,
    meta: { worktree: '/Users/hoi/orca/workspaces/wakii-site' },
    msgs: 12,
    lastAt: 1700000030000
  }
]

function stubTeamChatApi(opts: {
  currentPath: string | null
  tail?: { at: number; from: string; role?: string; channel?: string; text: string }[]
}): void {
  window.api = {
    ...window.api,
    teamChat: {
      ...window.api.teamChat,
      getTail: async () =>
        opts.tail ?? [
          tailMessage(),
          tailMessage({
            at: 1700000060000,
            from: 'weaver-3',
            role: 'worker',
            text: 'SF-2: auto-follow đã match meta.worktree — builtin mở đúng room `orca`'
          })
        ],
      getRooms: async () => rooms,
      getRoomStatus: async () => ({ captain: 'captain', state: 'adopt' }),
      getProjects: async () =>
        opts.currentPath ? { current: 'orca', currentPath: opts.currentPath, items: [] } : null,
      send: async () => ({ ok: true }),
      roomCmd: async () => ({ ok: true }),
      pollNow: async () => ({ ok: true }),
      pageReq: async () => ({ ok: true }),
      getPageRes: async () => null,
      searchReq: async () => ({ ok: true }),
      getSearchRes: async () => null,
      onTailChanged: () => () => {}
    }
  }
}

// Focus = orca worktree → auto-follow mở room `orca` (meta.worktree khớp currentPath).
export const followRoom = defineFixture({
  width: 305,
  setup() {
    stubTeamChatApi({ currentPath: '/Users/hoi/Desktop/projects/orca' })
  },
  render: () => (
    <div className="flex h-[420px] flex-col">
      <TeamChatPanel />
    </div>
  )
})

// Focus worktree chưa có room → general + CTA card tạo room.
export const wtNoRoom = defineFixture({
  width: 305,
  setup() {
    stubTeamChatApi({ currentPath: '/Users/hoi/Desktop/projects/wt/hoi59-sf2' })
  },
  render: () => (
    <div className="flex h-[420px] flex-col">
      <TeamChatPanel />
    </div>
  )
})

// SF-2b widgets: [HỎI] form + [PLAN] actions + approve chip (renderContent parity).
export const widgets = defineFixture({
  width: 305,
  setup() {
    stubTeamChatApi({
      currentPath: '/Users/hoi/Desktop/projects/orca',
      tail: [
        tailMessage({
          at: 1700000010000,
          from: 'captain',
          text: '[HỎI] Chốt hướng builtin?\n1. Room follow? (a) meta.worktree (b) tên worktree\n2. CTA? (a) có (b) không'
        }),
        tailMessage({
          at: 1700000020000,
          from: 'weaver-3',
          role: 'worker',
          text: '[PLAN] SF-2b port renderContent widgets từ plugin'
        }),
        tailMessage({
          at: 1700000030000,
          from: 'worker-host',
          role: 'worker',
          text: 'Phase-A xong { "kind": "approve", "ref": "SF-2b" }'
        })
      ]
    })
  },
  render: () => (
    <div className="flex h-[560px] flex-col">
      <TeamChatPanel />
    </div>
  )
})

// Autonomy dropdown catalog: Project select + States checkbox (CEO yêu cầu 18/11).
export const autonomyCatalog = defineFixture({
  width: 305,
  setup() {
    stubTeamChatApi({ currentPath: '/Users/hoi/Desktop/projects/orca' })
    window.api = {
      ...window.api,
      teamChat: {
        ...window.api.teamChat,
        getAutonomySettings: async () => ({
          ok: true,
          settings: {
            enabled: false,
            taskSource: { kind: 'linear', projectId: '', stateIds: [] },
            maxConcurrent: 3,
            lastSeenIssueAt: null,
            stallMs: null
          }
        }),
        setAutonomySettings: async () => ({ ok: false, reason: 'fixture' }),
        getTickets: async () => ({ ok: true, tickets: [] }),
        getProviders: async () => ({ ok: true, providers: {} }),
        getLinearCatalog: async () => ({
          ok: true,
          catalog: {
            projects: [
              { id: 'proj-uuid-1', name: 'Wakii' },
              { id: 'proj-uuid-2', name: 'Orca Core' }
            ],
            states: [
              { id: 'Todo', name: 'Todo' },
              { id: 'In Progress', name: 'In Progress' },
              { id: 'In Review', name: 'In Review' }
            ],
            fetchedAt: 1700000000000
          }
        })
      }
    }
  },
  render: () => (
    <div className="flex flex-col">
      <AutonomyPanel room="orca" />
    </div>
  )
})
