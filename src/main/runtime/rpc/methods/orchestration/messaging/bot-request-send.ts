/** Stores mail to a bot with Orca's record of the request beside it, after the checks pass. */

import { isBotGroupMemberSession } from '../../../../../../shared/bots/bot-group'
import { runtimeBotGroups } from '../../../../../bots/bot-group-runtime'
import { randomUUID } from 'node:crypto'
import { runtimeBotChats } from '../../../../../bots/bot-chat-session'
import { chatHoldsAgentMail } from '../../../../../bots/bot-chat-mail-hold'
import { heldChatSentNext, namedChatHeld } from '../../../../../bots/bot-held-chat-request'
import { admitInOwnConversation, sessionAddress } from './bot-request-conversation'
import { groupRequestChat } from './bot-group-request-chat'
import { actsForOwner } from '../../../../../../shared/bots/bot-acts-for'
import { ownerChatCard } from './bot-request-owner-card'
import { botRequestView, type BotRequestRecord } from '../../../../../bots/bot-request-view'
import type { BotRequestAdmission } from '../../../../orchestration/db/bot-requests/bot-request-store'
import {
  BOT_REQUEST_TYPE_REFUSAL,
  botNotFound,
  botRequestRefusal,
  isBotRequestPurpose
} from '../../../../../bots/bot-request-policy'
import type { OrchestrationDb } from '../../../../orchestration/db/orchestration-db'
import { generateId } from '../../../../orchestration/db/generated-id'
import type { OrchestrationPartyIdentity as OrchestrationCallerIdentity } from '../../../../../../shared/orchestration/mailbox/orchestration-party-identity'
import { OrchestrationError } from '../../../../orchestration/orchestration-error'
import type { RunRow } from '../../../../orchestration/db/orchestration-records'
import type { RpcContext } from '../../../core'
import type { OrcaRuntimeService } from '../../../../orca-runtime'
export type { SendParamsInput } from './bot-request-send-params'
import type { SendParamsInput } from './bot-request-send-params'
export { mayReachBot } from './bot-request-reach'
import {
  botAddressReach,
  readActingSender,
  receivingBot,
  refuse,
  toOtherChat,
  type ActingSender,
  type ReceivingBot
} from './bot-recipient'
import { exposeMessage } from './mailbox-message-receipt'
import { recordReceiptForPostCommitNudge } from './mutation-replay-nudge'
import { botRequestChain, botRequestSendKey } from './bot-request-chain'
import { askedInConversation } from './bot-request-record'
import { resolveBareOrchestrationRecipient } from './recipient-routing'
import { sessionCallerOf } from '../../../../orchestration/addressing/orchestration-caller-identity'

/** Mail that reaches a bot, by any address, is held to who the sending turn is for; null for other mail. */
export async function sendToBot(
  // Fork union: upstream passes the full RpcContext (pairedDeviceId flows to chat-address).
  context: RpcContext,
  mail: {
    params: SendParamsInput
    from: string
    to: string
    sender: OrchestrationCallerIdentity
    routing: { run: RunRow | undefined }
    /** `--chat new`: the request opens a new chat on the receiving bot. */

    /** Fork union: a card answer or item mail marks the chat as picked for this reply. */
    chatPicked?: boolean
    /** Fork union: upstream's paired-device marker. */
    pairedDevice?: boolean
    /** Fork union: upstream's askers carried across a carried thread mute. */
    carriedAskers?: readonly import('../../../../../../shared/bots/bot-acts-for').BotRequestAsker[]
    newChat?: boolean
    /** Chosen by the sender (an item made for another bot), so it can find the mail it sent. */
    messageId?: string
    /** The recipient isn't woken until the caller runs `nudge`: an item it names is made first. */
    holdNudge?: boolean
    /** About something in the addressed chat (a comment on its item): lands there, a teammate's
     *  request included, instead of in a conversation of its own. */
    keepChat?: boolean
    /** Who sent it as the card shows them, for a sender this Orca has no record of (another computer's). */
    senderSnapshot?: string
    /** Image blocks admitted with the mail; bots' chats take none, so routing strips them again. */
    images?: readonly string[]
    /** A sender on a paired server, as the receiving side records it on the request. */
    pairedSender?: { computer: string; botName: string | null }
    /** Links the paired conversation before the bot is woken, once the mail is admitted. */
    onAdmitted?: () => void
  }
): Promise<{ receipt: unknown; nudge: () => void } | null> {
  const { runtime } = context
  const db = runtime.getOrchestrationDb()
  const senderRunId = mail.routing.run?.id
  const reach = botAddressReach(runtime, db, mail.to, mail.sender)
  const found = await receivingBot(runtime, reach, mail.to)
  if (!found) {
    return null
  }
  const receiving = mail.newChat ? { ...found, newChat: true } : found
  const callerSessionId = sessionCallerOf(context.orchestrationCaller)?.sessionId
  if (mail.to.includes('bot-group-member-') && !isBotGroupMemberSession(callerSessionId)) {
    throw new Error(
      'Group bot sessions accept peer requests only from current members of their own group.'
    )
  }
  // Fork port: upstream passes the whole mail (ActingMail); fork's shape already carries sender.
  const acting = await readActingSender(runtime, db, callerSessionId, mail, receiving)
  if (!acting) {
    return null
  }
  const held: (() => void)[] = []
  const receipt = await sendBotRequest({
    runtime,
    db,
    ...mail,
    receiving,
    acting,
    senderRunId,
    senderPaneKey: mail.sender.paneKey ?? undefined,
    recordMutationReceipt: context.recordMutationReceipt,
    ...(mail.holdNudge ? { held } : {})
  })
  // Its reply and any notice route back over the paired conversation, linked before the bot wakes.
  mail.onAdmitted?.()
  return { receipt, nudge: () => held.splice(0).forEach((nudge) => nudge()) }
}

type SendBotRequestArgs = {
  runtime: OrcaRuntimeService
  db: OrchestrationDb
  params: SendParamsInput
  from: string
  to: string
  receiving: ReceivingBot
  acting: ActingSender
  senderRunId: string | undefined
  senderPaneKey: string | undefined
  recordMutationReceipt: ((receipt: unknown) => void) | undefined
  messageId?: string
  keepChat?: boolean
  senderSnapshot?: string
  /** Nudges the sender runs later instead of now. */
  held?: (() => void)[]
}

/** Every refusal, from the first check to a blocked admission, leaves the owner's card. */
async function sendBotRequest(args: SendBotRequestArgs): Promise<unknown> {
  const card = ownerChatCard(
    args.acting,
    args.receiving,
    args.params,
    askedInConversation(args.runtime, args.acting)
  )
  try {
    return await admitBotRequestMail(args, card)
  } catch (error) {
    card.refused(error)
    throw error
  }
}

async function admitBotRequestMail(
  args: SendBotRequestArgs,
  card: ReturnType<typeof ownerChatCard>
): Promise<unknown> {
  const { runtime, db, params, receiving, acting } = args
  const chain = botRequestChain(db, acting.sessionId, acting.turn)
  /** Checked now and again just before storing, after every wait, against the bot as it is then. */
  const check = () => {
    const bot = runtime.bots.list().find((entry) => entry.id === receiving.bot.id)
    const refusal = bot
      ? botRequestRefusal({
          enabled: runtime.bots.enabled(),
          target: bot,
          senderBotId: acting.bot?.id ?? null,
          toOtherChat: toOtherChat(receiving, acting.sessionId),
          type: params.type,
          fromWorker: acting.worker !== undefined,
          chainDepth: chain.depth
        })
      : botNotFound(receiving.bot.name, runtime.bots.list())
    if (refusal || !bot || !isBotRequestPurpose(params.type)) {
      return refuse(refusal ?? BOT_REQUEST_TYPE_REFUSAL)
    }
    return { bot, purpose: params.type }
  }
  const { bot: target, purpose } = check()
  const groupScope = isBotGroupMemberSession(acting.sessionId)
    ? await runtimeBotGroups(runtime).peerScope(acting.sessionId, target.id, acting.turn.rootItemId)
    : null
  if (groupScope && receiving.newChat) {
    throw new OrchestrationError(
      'invalid_argument',
      "A group's bots answer in the group's own chats, so send it again without --chat new."
    )
  }
  const record: BotRequestRecord = {
    ...(groupScope
      ? {
          group: {
            id: groupScope.group.id,
            rootRequestId: groupScope.rootRequestId,
            rootSequence: groupScope.rootSequence,
            sourceSessionId: groupScope.source.sessionId,
            targetSessionId: groupScope.target.sessionId
          }
        }
      : {}),
    fromBotId: acting.bot?.id ?? null,
    fromBotName: acting.bot?.name ?? null,
    ...(acting.worker ? { fromWorker: true } : {}),
    toBotId: target.id,
    toBotName: target.name,
    purpose,
    depth: chain.depth,
    askers: acting.turn.askers,
    askedBy: acting.turn.askedBy,
    request: groupScope?.originalHumanInstruction ?? acting.turn.request,
    conversation: acting.conversation,
    ...(acting.triggeredBy ? { triggeredBy: acting.triggeredBy } : {}),
    ...(acting.turn.origin ? { origin: acting.turn.origin } : {}),
    ...askedInConversation(runtime, acting)
  }
  // A teammate's request never enters the owner's Chat, whatever address it was sent to.
  const ownConversation =
    !groupScope && (receiving.newChat === true || (!args.keepChat && !actsForOwner(record.askers)))
  // A worker's send is its own: another worker asking the same still gets an answer.
  const sendTurn = acting.worker ? `dispatch:${acting.worker}` : chain.turnKey
  const landsIn = groupRequestChat(groupScope, args, target.name)
  const key = {
    rootKey: chain.rootKey ?? `send:${randomUUID()}`,
    // Only this same send again is a duplicate; a new request to a bot the chain reached is delivered.
    ...(sendTurn ? { sendKey: botRequestSendKey(sendTurn, target, landsIn, purpose, params) } : {}),
    toBotId: target.id,
    purpose
  }
  const blockedReceipt = (
    blocked: Exclude<BotRequestAdmission, { kind: 'sent' }>
  ): { sent: false; receipt: unknown } => {
    const earlier = db.getMessageById(blocked.messageId)
    return {
      sent: false,
      receipt: {
        ...(earlier ? { message: exposeMessage(earlier) } : {}),
        duplicate: true,
        next: `${target.name} already has this request, so no second message was sent.`
      }
    }
  }
  const messageId = args.messageId ?? generateId('msg')
  // Checked before a conversation is made for it; the store checks again as it stores.
  const blocked = db.botRequestBlocked(key)
  if (blocked) {
    return blockedReceipt(blocked).receipt
  }
  // The whole payload is Orca's, so the receiving bot never reads the sender's own fields as these.
  const payload = JSON.stringify({ botRequest: botRequestView(record, messageId) })
  const request = {
    ...key,
    fromBotId: record.fromBotId,
    depth: record.depth,
    record: JSON.stringify(record)
  }
  /** `reserved`: the request's place is already held, so only its mail is stored. */
  /** `held`: the chat a failed turn holds that this request was kept out of, named to the sender. */
  const admit = (address: string, reserved = false, held: string | null = null) => {
    const recipient =
      address.startsWith('run:') && receiving.via === 'address'
        ? { ok: true as const, to: address, runId: address.slice('run:'.length) }
        : resolveBareOrchestrationRecipient({
            runtime,
            db,
            handle: address,
            senderRunId: args.senderRunId
          })
    if (!recipient.ok) {
      throw new OrchestrationError(recipient.code, recipient.message)
    }
    // The bot may have been paused or removed while the Chat was found.
    check()
    if (groupScope) {
      runtimeBotGroups(runtime).assertPeerScope(groupScope)
    }
    const mail = {
      id: messageId,
      from: args.from,
      to: recipient.to,
      subject: params.subject,
      body: params.body,
      type: purpose,
      priority: params.priority,
      threadId: params.threadId,
      payload,
      senderPaneKey: args.senderPaneKey,
      runId: recipient.runId,
      answerSenderSnapshot: args.senderSnapshot
    }
    const admission: BotRequestAdmission = reserved
      ? { kind: 'sent', message: db.admitReservedBotRequest(mail) }
      : db.admitBotRequest({ ...request, message: mail })
    if (admission.kind !== 'sent') {
      return blockedReceipt(admission)
    }
    const { message } = admission
    card.write({ messageId: message.id })
    const sent = recordReceiptForPostCommitNudge(
      args.recordMutationReceipt,
      { message: exposeMessage(message), next: heldChatSentNext(record, held, recipient.to) },
      () => runtime.notifyMessageArrived(message.to_handle, message.type)
    )
    if (args.held) {
      args.held.push(sent.nudge)
    } else {
      sent.nudge()
    }
    return { sent: true, receipt: sent.receipt }
  }
  /** `home`: the owner's Chat, told where a request it would have had went; null tells none. */
  const inOwnConversation = (home: { chat: string | null } | null, held: string | null = null) => {
    // Held before the chat is made, so a competing send makes none.
    const reservation = db.reserveBotRequest({ ...request, messageId })
    if (reservation.kind !== 'reserved') {
      return Promise.resolve(blockedReceipt(reservation).receipt)
    }
    return admitInOwnConversation(runtime, target, record, params.subject, home, {
      admit: (address) => admit(address, true, held),
      release: () => db.releaseBotRequest(messageId)
    })
  }
  if (groupScope) {
    return admit(sessionAddress(groupScope.target.sessionId)).receipt
  }
  if (ownConversation) {
    // Only a teammate's request Orca kept out of the Chat is noted there; `--chat new` was the sender's choice.
    return inOwnConversation(receiving.newChat === true ? null : { chat: target.chatSessionId })
  }
  if (receiving.via === 'address') {
    // A chat the sender named holds it the same way; status asks for nothing, so it may wait there.
    const held = await namedChatHeld(runtime, purpose, receiving.chat)
    return held ? inOwnConversation({ chat: held }, held) : admit(args.to).receipt
  }
  // Held through the store, so a new Chat can't retire this one between choosing it and mailing it.
  const chosen = await runtimeBotChats(runtime).withChat<{ held: string } | { receipt: unknown }>(
    target.id,
    async (sessionId) =>
      (await chatHoldsAgentMail(runtime, sessionId))
        ? { held: sessionId }
        : { receipt: admit(sessionAddress(sessionId)).receipt }
  )
  // A Chat whose last turn failed holds mail until its owner sends, so the request starts a chat of its
  // own, noted in the Chat that was chosen. Read once as it is chosen: a turn failing later still holds it.
  return 'held' in chosen ? inOwnConversation({ chat: chosen.held }, chosen.held) : chosen.receipt
}
