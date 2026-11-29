// Room redesign B — evidence ảnh rail (redesign spec §6.2): thẻ bot live +
// duration, verdict card signature, khối rảnh. Component thuần — props props.
import { defineFixture } from '../../component-fixtures/component-fixture'
import type { BotGroupMessage } from '../../../../shared/bots/bot-group'
import { BotGroupRoomRail, type RailMember } from './bot-group-room-rail'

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

const members: RailMember[] = [
  { name: 'warden', working: true, doing: 're-review diff dd1f8017fc5..adee538b7d7' },
  { name: 'smith', working: true, doing: 'fix runtime-local-worktree-create-candidate.ts' },
  { name: 'mason', working: false, doing: null },
  { name: 'scout', working: false, doing: null }
]

export const roomRail = defineFixture({
  width: 288,
  setup() {},
  render: () => (
    <div className="flex h-96 flex-col bg-background p-2">
      <BotGroupRoomRail
        members={members}
        messages={[
          systemLine(
            'v1',
            'warden',
            'Re-review tổng item 6 dd1f8017fc5..adee538b7d7 — 2 P1 máy móc, logic PASS',
            {
              operationId: 'op1',
              stage: 'settled',
              outcome: 'failed'
            }
          )
        ]}
        updatedAt={Date.now()}
      />
    </div>
  )
})
