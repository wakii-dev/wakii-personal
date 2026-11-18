// HOI-63 — fixture tin daily digest (evidence ảnh): tin 📊 captain post bởi
// builtin tick mỗi 24h/room — text đúng format team-chat-worker-digest-section.
import { defineFixture } from '../../../component-fixtures/component-fixture'
import { ChatMessageList } from './chat-pane-widgets'
import type { TeamChatMessage } from './room-utils'

const msg = (over: Partial<TeamChatMessage>): TeamChatMessage => ({
  at: Date.now(),
  from: 'owner',
  role: 'owner',
  channel: 'orca',
  text: 'tin owner test',
  ...over
})

const H = 3_600_000
const now = Date.now()
const feed = [
  msg({ at: now - 5 * H, text: 'HOI-63 nhận việc: digest 1 tin/ngày' }),
  msg({
    at: now - 4 * H,
    from: 'weaver',
    role: 'worker',
    text: 'digest-section viết xong, test RED 3/7'
  }),
  msg({
    at: now - 3 * H,
    from: 'mason',
    role: 'worker',
    text: 'fixture page cho room-cmd đã build'
  }),
  msg({
    at: now - 30 * 60_000,
    from: 'captain',
    role: 'captain',
    text:
      '📊 Digest 24h #orca — tin: worker 2 · owner 1 · captain 1 | ' +
      'ticket đổi trạng thái: 2 | top: weaver(2), mason(1), owner(1)'
  })
]

const scrollRef = { current: null }

export const messageDigest = defineFixture({
  width: 305,
  setup() {},
  render: () => (
    <div className="flex h-[420px] flex-col">
      <ChatMessageList
        scrollRef={scrollRef as unknown as React.RefObject<HTMLDivElement | null>}
        onScroll={() => {}}
        older={[]}
        visible={feed}
        pending={[]}
        mmLivePath={null}
        onReply={() => {}}
      />
    </div>
  )
})
