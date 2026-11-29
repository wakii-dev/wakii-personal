// Item 6 — room live (renderer) — evidence ảnh: strip ghế đang làm + chip vấn đề mở (C1/C2),
// dòng system verdict ok/failed (A3) đúng contract message main-side (author kind 'system').
import { defineFixture } from '../../component-fixtures/component-fixture'
import type { BotGroupMessage } from '../../../../shared/bots/bot-group'
import { BotGroupRoomStrip, BotGroupSystemLineRow } from './bot-group-room-live'

const systemLine = (
  id: string,
  name: string,
  text: string,
  lifecycle: BotGroupMessage['lifecycle']
): BotGroupMessage => ({
  id,
  groupId: 'wakii-hq',
  sequence: 0,
  author: { kind: 'system', name },
  text,
  createdAt: Date.now(),
  turns: [],
  lifecycle
})

const seats = [
  { botId: 'warden', name: 'warden', task: 'Review branch b09ff4' },
  { botId: 'smith', name: 'smith', task: 'Fix P1 room line writer' },
  { botId: 'weaver', name: 'weaver', task: 'Renderer room live (item 6)' }
]

const problems = [
  { id: 'op1', name: 'warden', text: 'Provider 500 — turn failed after 12m', at: Date.now() },
  { id: 'r1', name: 'weaver', text: 'no answer yet', at: Date.now() }
]

const okLine = systemLine('a', 'smith', 'smith took the dispatch', {
  operationId: 'op2',
  stage: 'started'
})
const settledOk = systemLine('b', 'smith', '⚙ smith finished — ok', {
  operationId: 'op2',
  stage: 'settled',
  outcome: 'ok'
})
const settledFailed = systemLine('c', 'warden', '⚙ warden finished — failed', {
  operationId: 'op1',
  stage: 'settled',
  outcome: 'failed'
})
const cronFailed = systemLine('d', 'cron', '🛑 autonomy cron stalled — dispatch loop dừng 40m', {
  operationId: 'op3',
  stage: 'cron',
  outcome: 'failed'
})

export const roomLive = defineFixture({
  width: 420,
  setup() {
    // Component thuần — strip + system rows chỉ cần props.
  },
  interact: (frame) => {
    // Mở sẵn danh sách vấn đề để ảnh thấy cả chip lẫn list.
    frame.querySelector<HTMLButtonElement>('[data-testid="bot-group-room-problems"]')?.click()
  },
  render: () => (
    <div className="flex flex-col gap-4 p-3">
      <BotGroupRoomStrip seats={seats} problems={problems} />
      <div className="space-y-2">
        <BotGroupSystemLineRow message={okLine} />
        <BotGroupSystemLineRow message={settledOk} />
        <BotGroupSystemLineRow message={settledFailed} />
        <BotGroupSystemLineRow message={cronFailed} />
      </div>
    </div>
  )
})
