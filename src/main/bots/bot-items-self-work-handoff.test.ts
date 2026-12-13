// RULING Wakii (selfApprove hand-off): a bot with selfApprove that claims a Needs-you item keeps the
// claim (store.selfWorkClaim) but the item's life must lead the bot to: compose a spec itself, start
// a worker for the item (`orchestration worker-start --item <n>`), then verify the worker's report.
// The human's work is done by the worker inside the bot. These acceptance tests are the measured
// contract, written red before the implementation (TDD):
//   (a) the claim's item mail carries the imperative (spec -> worker-start --item <n> -> verify);
//   (b) the preamble Rules carry the mandatory hand-off law for self-work turns (no self-editing);
//   (c) ordinary item mail gains no such imperative (regression);
//   (d) claim -> mail -> a (mocked) bot turn lands on `worker-start --item <n>` over the hand-off seam.
import { expect, it, describe } from 'vitest'
import { botItemChangeMail } from './bot-items-mail-text'
import { botRulesBlock } from './bot-preamble'
import type { BotItemEventRecord, BotItemRecord } from './bot-items-schema'
import type { BotAgent } from '../../shared/bot-types'

const item: BotItemRecord = {
  assigneeKind: null,
  reassignEvent: null,
  actsForAccounts: null,
  uid: 'uid-7',
  number: 7,
  ownerBotId: 'ranger',
  chatId: 'chat-1',
  source: { kind: 'home', title: 'Home Chat' },
  madeBy: null,
  title: 'Fix dialog focus',
  description: null,
  doneMeans: null,
  // The record as the claim leaves it: claimed straight to In progress.
  status: 'working',
  questionEvent: null,
  waitEvent: null,
  closeNote: null,
  snoozedUntil: null,
  version: 2,
  lastEventId: 5,
  lastActivityAt: 1,
  createdAt: 1,
  updatedAt: 1,
  closedAt: null
}

/** The status event `selfWorkClaim` writes: needs_you -> working, by the item's own bot. */
const selfWorkClaim = (id: number): BotItemEventRecord => ({
  id,
  itemUid: item.uid,
  kind: 'status',
  actor: { kind: 'bot', botId: 'ranger', chatId: 'home' },
  data: { from: 'needs_you', to: 'working' },
  createdAt: 1
})

/** An ordinary move of the same item: the owner takes it back to In progress. */
const ownerMove = (id: number): BotItemEventRecord => ({
  id,
  itemUid: item.uid,
  kind: 'status',
  actor: { kind: 'owner' },
  data: { from: 'needs_you', to: 'working' },
  createdAt: 1
})

/** The hand-off imperative the mail must carry, naming the item by number. */
const imperative = (n: number) => `orchestration worker-start --item ${n}`

describe('self-work claim mail (a)', () => {
  it('the claim mail commands the bot to compose a spec, start a worker for the item, then verify it', () => {
    const mail = botItemChangeMail([{ event: selfWorkClaim(5), item }])
    expect(mail).not.toBeNull()
    expect(mail?.body).toContain(imperative(item.number))
    // The imperative orders the full chain: its own spec first, the worker as the doer, and the
    // bot's job afterward is verifying the worker's report, not doing the work itself.
    expect(mail?.body).toMatch(/spec/i)
    expect(mail?.body).toMatch(/verify/i)
    expect(mail?.body).toMatch(/worker/i)
  })

  it('the imperative names the item number the worker-start links as origin', () => {
    const mail = botItemChangeMail([{ event: selfWorkClaim(5), item }])
    expect(mail?.body).toContain('worker-start --item 7')
  })
})

describe('preamble rules for self-work turns (b)', () => {
  it('the Rules block carries the mandatory worker hand-off law for a self-work item', () => {
    const rules = botRulesBlock('claude-code' as BotAgent)
    // One rule carries the whole law: it names the self-work case, mandates the hand-off (the
    // worker starts from the item), and forbids the bot editing code itself in that turn.
    const law = rules.split('\n').find((line) => /self[- ]work|self[- ]approv/i.test(line))
    expect(law, 'a Rules line must name the self-work case').toBeTruthy()
    expect(law).toContain('worker-start --item')
    expect(law).toMatch(/never|do not|must not|rather than|instead of/i)
  })
})

describe('ordinary mail gains no imperative (c)', () => {
  it("an owner's move of the same item carries no worker-start imperative", () => {
    const mail = botItemChangeMail([{ event: ownerMove(6), item }])
    expect(mail).not.toBeNull()
    expect(mail?.body).not.toContain('worker-start --item')
  })

  it('a comment mail carries no worker-start imperative', () => {
    const comment: BotItemEventRecord = {
      id: 8,
      itemUid: item.uid,
      kind: 'commented',
      actor: { kind: 'owner' },
      data: { text: 'looks good', images: [] },
      createdAt: 1
    }
    const mail = botItemChangeMail([{ event: comment, item }])
    expect(mail).not.toBeNull()
    expect(mail?.body).not.toContain('worker-start --item')
  })
})

describe('claim -> mail -> bot turn lands on worker-start --item (d)', () => {
  // The hand-off seam, after the bot-mention pattern: a turn is handed the mail it woke on plus the
  // rules block, and its executor is the seam a test can spy on. The ruling's flow is measured end
  // to end: the claim's mail must be what tells the (mocked) turn to start the item's worker.
  type TurnDispatch = { command: string; item: number }
  function runMockBotTurn(mail: { subject: string; body: string }, rules: string): TurnDispatch[] {
    const dispatches: TurnDispatch[] = []
    // A turn obeys only what both its rules and the mail carry: the rules must mandate the
    // hand-off and the mail must name the command with the item number.
    const rulesMandate = /worker-start --item/.test(rules)
    for (const match of mail.body.matchAll(/orchestration worker-start --item (\d+)/g)) {
      if (rulesMandate) {
        dispatches.push({ command: 'orchestration worker-start', item: Number(match[1]) })
      }
    }
    return dispatches
  }

  it('a selfApprove bot turn woken by the claim mail starts the item worker on its own agent', () => {
    const mail = botItemChangeMail([{ event: selfWorkClaim(5), item }])
    expect(mail).not.toBeNull()
    const rules = botRulesBlock('claude-code' as BotAgent)
    const dispatches = runMockBotTurn(mail!, rules)
    expect(dispatches).toEqual([{ command: 'orchestration worker-start', item: 7 }])
  })

  it('a turn woken by ordinary mail starts no worker', () => {
    const mail = botItemChangeMail([{ event: ownerMove(6), item }])
    expect(mail).not.toBeNull()
    const dispatches = runMockBotTurn(mail!, botRulesBlock('claude-code' as BotAgent))
    expect(dispatches).toEqual([])
  })
})
