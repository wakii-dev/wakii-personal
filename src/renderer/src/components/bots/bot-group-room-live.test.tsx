// @vitest-environment happy-dom

// Item 6 — group chat live layer: merge timeline (messages + system line event
// theo thời gian), roomMembersLive ghép member/seat theo tên, anchor gate c =
// event đếm chung itemCount (mergeTimeline giữ độ dài đủ cho follow hook).
import { describe, expect, it } from 'vitest'
import {
  mergeTimeline,
  roomMembersLive,
  roomEventKey,
  type RoomMemberLive
} from './bot-group-room-live'
import { botGroupPeerLine } from '../../../../shared/bots/bot-group-peer-line'
import type { TeamChatRoomLiveEvent } from '../../../../preload/api/team-chat-api'

const event = (id: number, at: number, severity = 'info'): TeamChatRoomLiveEvent => ({
  id,
  kind: 'ticket.timeline',
  at,
  text: `HOI-28 event ${id}`,
  severity: severity as TeamChatRoomLiveEvent['severity']
})

describe('mergeTimeline (item 6 — group chat room live)', () => {
  it('gép message + event theo thời gian, event line rơi đúng chỗ nó xảy ra', () => {
    const messages = [
      { createdAt: 1000, id: 'm1' },
      { createdAt: 3000, id: 'm2' }
    ]
    const events = [event(1, 2000), event(2, 4000)]
    const timeline = mergeTimeline(messages, events)
    expect(timeline.map((item) => item.at)).toEqual([1000, 2000, 3000, 4000])
    expect(timeline[0].message?.id).toBe('m1')
    expect(timeline[1].event?.id).toBe(1)
    expect(timeline[2].message?.id).toBe('m2')
    expect(timeline[3].event?.id).toBe(2)
    // Gate c: mọi mục timeline là một row — follow itemCount = messages + events.
    expect(timeline).toHaveLength(messages.length + events.length)
  })

  it('room key + key event duy nhất cho React', () => {
    expect(roomEventKey(event(7, 0))).toBe('live:7')
  })

  it('A2 — fromReports là "reported", không phải "followed up"', () => {
    const line = botGroupPeerLine({
      author: { kind: 'bot', id: 'b1', name: 'warden' },
      fromReports: true,
      turns: []
    } as unknown as Parameters<typeof botGroupPeerLine>[0])
    expect(line).toEqual({ kind: 'reported', bot: 'warden' })
  })

  it('roomMembersLive: ghép theo tên không hoa thường, session working thắng, task làm dòng phụ', () => {
    const botA = { id: 'a', name: 'Smith' } as RoomMemberLive['bot']
    const botB = { id: 'b', name: 'scout' } as RoomMemberLive['bot']
    const members = roomMembersLive(
      [botA, botB],
      [
        { name: 'smith', agent: 'claude', state: 'working', task: 'merge nhánh hoi-28' },
        { name: 'scout', agent: 'claude', state: 'idle', task: '' }
      ],
      new Set(['b'])
    )
    expect(members[0]).toMatchObject({ working: true, doing: 'merge nhánh hoi-28' })
    // Session của bot đang chạy → working dù ghế nói idle.
    expect(members[1].working).toBe(true)
    expect(members[1].doing).toBeNull()
  })
})
