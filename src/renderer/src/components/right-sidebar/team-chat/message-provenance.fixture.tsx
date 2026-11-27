// HOI-70 — fixture chip provenance (evidence ảnh): tin DONE có số + dòng nguồn →
// chip 🔗 nguồn; tin có số thiếu nguồn → chip ⚠ thiếu nguồn; tin không số → không chip;
// tin owner có số không chip. Render ChatMessageList trực tiếp (data-only, 0 IPC).
import { defineFixture } from '../../../component-fixtures/component-fixture'
import { ChatMessageList } from './chat-pane-widgets'
import type { TeamChatMessage } from './room-utils'

const msg = (over: Partial<TeamChatMessage>): TeamChatMessage => ({
  at: Date.now(),
  from: 'weaver',
  role: 'worker',
  channel: 'orca',
  text: 'tin worker test',
  ...over
})

const sourcedMsg = msg({
  text: 'DONE HOI-70 — vitest 26/26 exit=0\nNguồn: vitest run lúc 02:30'
})
const missingMsg = msg({
  from: 'smith',
  text: 'DONE HOI-71 — suite 19/19 exit=0'
})
const plainMsg = msg({
  from: 'scout',
  text: 'đang đọc code renderer team-chat, chưa có gì đo'
})
const ownerMsg = msg({
  from: 'owner',
  role: 'owner',
  text: 'ticker 26/26 test xanh giữ nguyên'
})

const scrollRef = { current: null }

export const provenanceChip = defineFixture({
  width: 305,
  setup() {
    // ChatMessageList chỉ render — không cần api teamChat.
    // Cao 560: tin 4 bị HOI-61 grouping đẩy cuối list (tin mã đơn lẻ flush cuối),
    // 420px cắt mất khỏi viewport.
  },
  render: () => (
    <div className="flex h-[680px] flex-col">
      <ChatMessageList
        scrollRef={scrollRef as unknown as React.RefObject<HTMLDivElement | null>}
        onScroll={() => {}}
        older={[]}
        visible={[sourcedMsg, missingMsg, plainMsg, ownerMsg]}
        pending={[]}
        mmLivePath={null}
        onReply={() => {}}
      />
    </div>
  )
})
