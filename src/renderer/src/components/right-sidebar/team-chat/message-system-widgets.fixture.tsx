// HOI-60 — fixtures tin system widget: poll/warning/status + meta cũ (evidence ảnh).
import { defineFixture } from '../../../component-fixtures/component-fixture'
import { TeamChatPanel } from './TeamChatPanel'

const sysMessage = (
  over: Partial<{ at: number; from: string; role: string; channel: string; text: string }> = {}
) => ({
  at: 1700000000000,
  from: 'system',
  role: 'system',
  channel: 'orca',
  text: '',
  ...over
})

const rooms = [
  {
    id: 'orca',
    status: 'open',
    feature: null,
    run: null,
    meta: { worktree: '/Users/hoivu/Desktop/projects/orca' },
    msgs: 2222,
    lastAt: 1700000060000
  }
]

export const systemWidgets = defineFixture({
  width: 305,
  setup() {
    window.api = {
      ...window.api,
      teamChat: {
        ...window.api.teamChat,
        getTail: async () => [
          sysMessage({ text: '🤝 Captain mới #orca: term_xyz — worktree wt/orca' }),
          sysMessage({ at: 1700000010000, text: '✅ RECEIPT: HOI-59 done — evidence 📷shot' }),
          sysMessage({ at: 1700000020000, text: '⚙️ cron tick xong — không khớp prefix nào' }),
          sysMessage({
            at: 1700000030000,
            text: '⚠️ [STUCK] weaver HOI-60 im 45 phút — term_abc123 im, check pane'
          }),
          sysMessage({
            at: 1700000040000,
            text: '🔄 poll: fetched 12 · mới 2 · tickets [HOI-60, HOI-59]'
          })
        ],
        getRooms: async () => rooms,
        getRoomStatus: async () => ({ captain: 'captain', state: 'adopt' }),
        getProjects: async () => ({
          current: 'orca',
          currentPath: '/Users/hoivu/Desktop/projects/orca',
          items: []
        }),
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
  },
  render: () => (
    <div className="flex h-[420px] flex-col">
      <TeamChatPanel />
    </div>
  )
})
