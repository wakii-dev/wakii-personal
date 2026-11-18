// HOI-61 — fixture thread theo ticket HOI-xx (evidence ảnh): 2 tin HOI-60 gộp card
// đếm 2 + tin mới nhất hiện text; tin khác mã/không mã render như cũ kèm chip.
import { defineFixture } from '../../../component-fixtures/component-fixture'
import { TeamChatPanel } from './TeamChatPanel'

const msg = (
  at: number,
  from: string,
  role: string,
  text: string
): { at: number; from: string; role: string; channel: string; text: string } => ({
  at,
  from,
  role,
  channel: 'orca',
  text
})

const rooms = [
  {
    id: 'orca',
    status: 'open',
    feature: null,
    run: null,
    meta: { worktree: '/Users/hoivu/Desktop/projects/orca' },
    msgs: 2222,
    lastAt: 1700000070000
  }
]

export const ticketThreads = defineFixture({
  width: 305,
  // Cuộn lên đỉnh để card thread HOI-60 (2 tin gộp) vào khung ảnh evidence.
  async interact(frame) {
    const scroller = frame.querySelector('[data-testid="chat-scroll"]')
    if (scroller) {
      scroller.scrollTop = 0
      scroller.dispatchEvent(new Event('scroll'))
    }
  },
  setup() {
    window.api = {
      ...window.api,
      teamChat: {
        ...window.api.teamChat,
        getTail: async () => [
          msg(1700000000000, 'captain', 'captain', 'HOI-60: tách tin system thành widget'),
          msg(1700000010000, 'weaver', 'worker', 'HOI-60 xong 4 test đỏ trước impl'),
          msg(1700000020000, 'smith', 'worker', 'HOI-59 nhận việc absorb lane khác'),
          msg(1700000030000, 'captain', 'captain', 'Chốt scope HOI-60: chỉ render layer'),
          msg(1700000040000, 'forge', 'worker', 'CI windows lại đỏ Rosetta — tách việc'),
          msg(1700000050000, 'captain', 'captain', 'Nhờ CEO duyệt hướng A')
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
