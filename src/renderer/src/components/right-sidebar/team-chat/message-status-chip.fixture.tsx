// HOI-62 — fixture chip trạng thái tin owner (evidence ảnh): ⏳ pending (trong
// outbox chưa landed), ✅ landed (tail thấy tin), ⚠ quá hạn retry 60s (lỗi route),
// tin captain không chip. Render ChatMessageList trực tiếp để seed pending prop.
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

const pendingMsg = msg({ text: 'Duyệt [PLAN] hướng chip trạng thái tin owner' })
const landedMsg = msg({ text: 'Kế hoạch tiếp theo: gộp lane ticket vào feed' })
const failedMsg = msg({
  at: Date.now() - 70000,
  text: 'Tin gửi khi worker dead — retry quá 60s bị bỏ'
})
const captainMsg = msg({
  from: 'captain',
  role: 'captain',
  text: 'HOI-62 nhận việc: chip ⏳/✅/⚠ tin owner'
})

const scrollRef = { current: null }

export const statusChip = defineFixture({
  width: 305,
  setup() {
    // ChatMessageList chỉ render — không cần api teamChat.
  },
  render: () => (
    <div className="flex h-[420px] flex-col">
      <ChatMessageList
        scrollRef={scrollRef as unknown as React.RefObject<HTMLDivElement | null>}
        onScroll={() => {}}
        older={[]}
        visible={[pendingMsg, landedMsg, failedMsg, captainMsg]}
        pending={[pendingMsg, failedMsg]}
        mmLivePath={null}
        onReply={() => {}}
      />
    </div>
  )
})
