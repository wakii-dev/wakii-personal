// Ticket events and cron alerts from team-chat land as system lines in the same-named room, each
// once; a room without a group of that name mirrors nothing.
import { describe, expect, it } from 'vitest'
import { fixture } from './bot-group-native-runtime.test-fixture'
import {
  mirrorTimelineRow,
  roomGroupOf,
  type TeamChatTimelineRow
} from './bot-group-ticket-timeline'

const event = (id: number, room: string, payload: Record<string, unknown>): TeamChatTimelineRow => ({
  source: 'event',
  id,
  room,
  payload: JSON.stringify(payload)
})

describe('the team-chat timeline mirrored into rooms', () => {
  it('maps a team-chat room to the bot group of the same name, case-insensitive', async () => {
    const { groups } = fixture()
    await groups.create({ name: 'wakii-hq', botIds: ['bot-0'] })
    expect(roomGroupOf(groups, 'wakii-hq')?.name).toBe('wakii-hq')
    expect(roomGroupOf(groups, '  Wakii-HQ ')?.id).toBe(roomGroupOf(groups, 'wakii-hq')?.id)
    expect(roomGroupOf(groups, 'no-such-room')).toBeNull()
  })

  it('writes a ticket event as a system line with its ticket, stage and actor', async () => {
    const { groups } = fixture()
    const group = await groups.create({ name: 'wakii-hq', botIds: ['bot-0'] })
    const written = mirrorTimelineRow(
      groups,
      event(7, 'wakii-hq', { ticket: 'HOI-77', stage: 'building', actor: 'warden' })
    )
    expect(written?.groupId).toBe(group.id)
    expect(groups.store.message('ticket-event:7')).toMatchObject({
      groupId: group.id,
      author: { kind: 'system', name: 'autonomy' },
      text: '⚙ [HOI-77] ticket stage: building — by warden',
      lifecycle: { operationId: 'ticket-event:7', stage: 'ticket', ticket: 'HOI-77', actor: 'warden' }
    })
    // A replayed event writes nothing again.
    expect(mirrorTimelineRow(groups, event(7, 'wakii-hq', { ticket: 'HOI-77' }))).toBeNull()
    expect(groups.store.messages(group.id)).toHaveLength(1)
  })

  it('keeps a cron 🛑 alert as failed and a ⚠️ one without an outcome', async () => {
    const { groups } = fixture()
    const group = await groups.create({ name: 'wakii-hq', botIds: ['bot-0'] })
    const alert = (id: number, text: string): TeamChatTimelineRow => ({
      source: 'cron',
      id,
      room: 'wakii-hq',
      payload: JSON.stringify({ text })
    })
    mirrorTimelineRow(groups, alert(11, '🛑 Autonomy: captain offline 3 ticks'))
    mirrorTimelineRow(groups, alert(12, '⚠️ Autonomy: hand-off chưa ai claim'))
    // Not an alert: mirrored by no line.
    mirrorTimelineRow(groups, alert(13, 'tin hand-off thường cho room'))
    expect(groups.store.message('cron-alert:11')).toMatchObject({
      groupId: group.id,
      text: '🛑 Autonomy: captain offline 3 ticks',
      lifecycle: { stage: 'cron', outcome: 'failed' }
    })
    expect(groups.store.message('cron-alert:12')).toMatchObject({
      lifecycle: { stage: 'cron' }
    })
    expect(groups.store.message('cron-alert:12')?.lifecycle?.outcome).toBeUndefined()
    expect(groups.store.message('cron-alert:13')).toBeNull()
    expect(groups.store.messages(group.id)).toHaveLength(2)
  })

  it('mirrors nothing for a room with no group of that name', async () => {
    const { groups } = fixture()
    await groups.create({ name: 'elsewhere', botIds: ['bot-0'] })
    expect(mirrorTimelineRow(groups, event(9, 'orca', { ticket: 'HOI-1' }))).toBeNull()
    expect(
      groups.store.list().flatMap((group) => groups.store.messages(group.id))
    ).toHaveLength(0)
  })
})
