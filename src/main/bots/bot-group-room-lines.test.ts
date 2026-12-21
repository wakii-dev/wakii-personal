// The room's main-side lifecycle lines: a dispatch says what was asked, a settled turn says how it
// ended, each written once into its own room and read back like any post.
import { randomUUID } from 'node:crypto'
import { describe, expect, it, vi } from 'vitest'
import { agentJournalSubmissionKey } from '../../shared/agent-session/journal/agent-session-journal-item-key'
import { fixture, groupNativeMocks } from './bot-group-native-runtime.test-fixture'
import { deliverTurn } from './bot-group-delivery'
import { handOffGroupMentions } from './bot-group-mention-handoffs'
import { noteBotGroupMemberReply } from './bot-group-latest'
import { appendRoomLifecycleLine } from './bot-group-room-lines'

const mocks = groupNativeMocks()

describe('room lifecycle lines', () => {
  it('writes the verdict once when a turn settles with a reply', async () => {
    const { groups, runtime } = fixture()
    const group = await groups.create({ name: 'Review', botIds: ['bot-0'] })
    const asked = await groups.send({
      groupId: group.id,
      revision: group.revision,
      messageId: randomUUID(),
      text: '@Scout look'
    })
    const operationId = asked.turns[0]!.operationId
    mocks.snapshot.mockImplementation(async (sessionId) =>
      journal(sessionId, [{ operationId, text: 'Found it', at: asked.createdAt }])
    )
    await noteBotGroupMemberReply(runtime, group.members[0]!.sessionId, `t-${operationId}`)
    const verdict = groups.store.message(`lifecycle:${operationId}:settled`)
    expect(verdict).toMatchObject({
      groupId: group.id,
      author: { kind: 'system', name: 'Scout' },
      text: '⚙ Scout finished — ok',
      lifecycle: { operationId, stage: 'settled', outcome: 'ok' }
    })
    // A replayed end writes nothing again.
    await noteBotGroupMemberReply(runtime, group.members[0]!.sessionId, `t-${operationId}`)
    expect(groups.store.messages(group.id).filter((m) => m.id.startsWith('lifecycle:'))).toHaveLength(
      1
    )
  })

  it('says interrupted without a reply and failed with a turn error', async () => {
    const { groups, runtime } = fixture()
    const quiet = await groups.create({ name: 'Quiet', botIds: ['bot-0'] })
    // Mentions only, so the later post starts no turn of its own.
    groups.store.put({ ...quiet, replyMode: { kind: 'mentions' } })
    const asked = await groups.send({
      groupId: quiet.id,
      revision: quiet.revision,
      messageId: randomUUID(),
      text: '@Scout look'
    })
    const operationId = asked.turns[0]!.operationId
    mocks.snapshot.mockImplementation(async (sessionId) =>
      journal(sessionId, [{ operationId, text: '', at: 0 }], 'stopped')
    )
    await noteBotGroupMemberReply(runtime, quiet.members[0]!.sessionId, `t-${operationId}`)
    expect(groups.store.message(`lifecycle:${operationId}:settled`)).toMatchObject({
      text: '⚙ Scout finished — interrupted',
      lifecycle: { stage: 'settled', outcome: 'interrupted' }
    })

    // A turn stopped by the room carries its error: the verdict reads failed.
    const stoppedRoom = await groups.create({ name: 'Stopped', botIds: ['bot-0'] })
    const doomed = await groups.send({
      groupId: stoppedRoom.id,
      revision: stoppedRoom.revision,
      messageId: randomUUID(),
      text: '@Scout look'
    })
    const doomedOperation = doomed.turns[0]!.operationId
    await groups.stop(stoppedRoom.id)
    mocks.snapshot.mockImplementation(async (sessionId) =>
      journal(sessionId, [{ operationId: doomedOperation, text: '', at: 0 }], 'stopped')
    )
    await noteBotGroupMemberReply(
      runtime,
      stoppedRoom.members[0]!.sessionId,
      `t-${doomedOperation}`
    )
    expect(groups.store.message(`lifecycle:${doomedOperation}:settled`)).toMatchObject({
      text: '⚙ Scout finished — failed',
      lifecycle: { stage: 'settled', outcome: 'failed' }
    })
  })

  it('writes no lifecycle line for an owner post and one for a delivered hand-off', async () => {
    const { groups } = fixture()
    mocks.send.mockImplementation(async () => ({ kind: 'sent' }))
    const group = await groups.create({ name: 'Review', botIds: ['bot-0'] })
    const post = await groups.send({
      groupId: group.id,
      revision: group.revision,
      messageId: randomUUID(),
      text: 'hello'
    })
    await vi.waitFor(() => expect(groups.store.pending()).toEqual([]))
    expect(groups.store.messages(group.id).filter((m) => m.id.startsWith('lifecycle:'))).toEqual([])

    // A hand-off line: the speaker's message mentions Forge, whose turn delivery says so.
    const turn = { ...post.turns[0]!, operationId: randomUUID() }
    const contexts = new Map([[turn.operationId, '[]']])
    const handoff = groups.store.append(
      {
        id: 'handoff-root',
        groupId: group.id,
        author: { kind: 'bot', id: 'bot-0', name: 'Scout' },
        text: 'passing this on',
        createdAt: Date.now(),
        requester: { id: 'bot-0', name: 'Scout' },
        mentioned: true,
        turns: [turn]
      },
      contexts
    )
    await deliverTurn(groups, handoff, handoff.turns[0]!)
    expect(groups.store.message(`lifecycle:${turn.operationId}:started`)).toMatchObject({
      groupId: group.id,
      author: { kind: 'system', name: 'Scout' },
      text: 'Scout took the dispatch',
      lifecycle: { operationId: turn.operationId, stage: 'started' }
    })
  })

  it("carries the naming reply as the hand-off's content, not a stub", async () => {
    const { groups } = fixture()
    mocks.send.mockImplementation(async () => ({ kind: 'sent' }))
    const group = await groups.create({ name: 'Review', botIds: ['bot-0', 'bot-1'] })
    const root = await groups.send({
      groupId: group.id,
      revision: group.revision,
      messageId: 'human',
      text: 'ship it'
    })
    const speaking = {
      ...root.turns[0]!,
      operationId: randomUUID(),
      handedOff: undefined
    }
    const line = groups.store.append({
      id: 'scout-line',
      groupId: group.id,
      author: { kind: 'bot', id: 'bot-0', name: 'Scout' },
      text: 'please take this',
      createdAt: Date.now(),
      rootRequestId: root.id,
      rootSequence: root.sequence,
      turns: [speaking]
    })
    await handOffGroupMentions(groups, line, speaking, {
      full: 'please @Forge continue here',
      saved: 'please @Forge continue here'
    })
    const stored = groups.store.message(`handoff:${speaking.operationId}:bot-1`)
    expect(stored?.text).toBe('please @Forge continue here')
    expect(stored?.requester).toEqual({ id: 'bot-0', name: 'Scout' })
    // Its delivery wrote the started line into the same room.
    await vi.waitFor(() =>
      expect(
        groups.store
          .messages(group.id)
          .some((m) => m.lifecycle?.stage === 'started' && m.text === 'Forge took the dispatch')
      ).toBe(true)
    )
  })

  it('keeps a line inside its own room', async () => {
    const { groups } = fixture()
    const first = await groups.create({ name: 'First', botIds: ['bot-0'] })
    const second = await groups.create({ name: 'Second', botIds: ['bot-0'] })
    const written = appendRoomLifecycleLine(groups, first.id, {
      operationId: 'op-x',
      botName: 'Scout',
      stage: 'settled',
      outcome: 'failed'
    })
    expect(written?.text).toBe('⚙ Scout finished — failed')
    expect(groups.store.message('lifecycle:op-x:settled')).not.toBeNull()
    expect(groups.store.roomMessages(second.id, undefined)).toEqual([])
    // A second write of the same line loses the id race and writes nothing.
    expect(
      appendRoomLifecycleLine(groups, first.id, {
        operationId: 'op-x',
        botName: 'Scout',
        stage: 'settled',
        outcome: 'failed'
      })
    ).toBeNull()
    expect(groups.store.messages(first.id)).toHaveLength(1)
  })
})

/** A member's journal with each given operation answered and ended at its time. */
function journal(
  sessionId: string,
  replies: { operationId: string; text: string; at: number }[],
  state: 'completed' | 'stopped' = 'completed'
) {
  const stamp = { sequence: 1, revision: 1, observedAt: 1 }
  return {
    sessionId,
    cursor: { epoch: 'e', sequence: 1 },
    submissions: replies.map(({ operationId }) => ({
      clientMessageId: operationId,
      fence: 1,
      payloadFingerprint: operationId,
      dispatchState: 'accepted' as const,
      providerItemId: null,
      reason: null,
      submittedAt: 1,
      resolvedAt: 1
    })),
    items: replies.flatMap(({ operationId, text, at }) => {
      const key = agentJournalSubmissionKey(operationId)
      return [
        {
          ...stamp,
          itemId: key,
          body: { kind: 'message' as const, role: 'user' as const, blocks: [] }
        },
        {
          ...stamp,
          itemId: `turn-${operationId}`,
          body: {
            kind: 'turn' as const,
            turnId: `t-${operationId}`,
            state,
            userItemId: key,
            ...(state === 'completed' ? { completedAt: at } : {})
          }
        },
        {
          ...stamp,
          itemId: `reply-${operationId}`,
          turnScope: { kind: 'turn' as const, turnItemId: `turn-${operationId}` },
          body: {
            kind: 'message' as const,
            role: 'assistant' as const,
            blocks: [{ type: 'text' as const, text }]
          }
        }
      ]
    })
  }
}
