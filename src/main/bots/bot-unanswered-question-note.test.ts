import { describe, expect, it } from 'vitest'
import { createBotUnansweredQuestionNote } from './bot-unanswered-question-note'

function host() {
  const ended = new Map<string, number>()
  const note = createBotUnansweredQuestionNote(async (sessionId) => ended.get(sessionId) ?? 0)
  /** Which of the chat's next `count` turns carry the note, each ending after it. */
  const noted = async (sessionId: string, count: number): Promise<number[]> => {
    const turns: number[] = []
    for (let turn = 1; turn <= count; turn += 1) {
      if (await note(sessionId)) {
        turns.push(turn)
      }
      ended.set(sessionId, turn)
    }
    return turns
  }
  return noted
}

describe('the note on questions the owner left unanswered', () => {
  it('rides every fifth turn of an owner chat', async () => {
    const noted = host()
    expect(await noted('home', 12)).toEqual([5, 10])
  })
})
