import * as z from 'zod'
import { ConnectorReview } from '../../connector-review-contract'
import { CONNECTOR_ACTION_VERBS, ConnectorActionArgs } from '../../connector-action-contract'
import { CONNECTOR_SOURCES } from '../../connectors/external-conversation-link'
import { AgentLaunchFields } from '../agent-launch-params'

/** Why `connector.reply` refused; connector_unavailable comes after the host's own retries. */
export const CONNECTOR_REPLY_ERROR_CODES = [
  'not_a_cloud_conversation',
  'no_current_turn',
  'connector_not_connected',
  'not_this_hosts_thread',
  'connector_unavailable',
  // A bot's Chat, which answers whichever direct message wrote last; its final message still posts.
  'bot_chat_reply',
  // The chat's conversation names a bot that is gone, off, or lives in another home.
  'not_this_bots_conversation'
] as const

// What a reply answers when its host can't post for anyone: an SSH relay, an older host, or connectors off or signed out.
export const CONNECTOR_REPLY_UNAVAILABLE =
  "Replies aren't available from this host yet; the agent's final message is posted to the thread when the turn ends."

const ReplyText = {
  replyId: z.string().min(1, 'Missing reply id'),
  text: z.string().min(1, 'Missing text'),
  // Inline notes on the pull request the conversation is on; elsewhere they follow the text.
  review: ConnectorReview.optional()
}

/** An agent's reply to its conversation's thread, from the pane or native chat it runs in; one replyId posts at most once. */
export const ConnectorReply = z.union([
  z.object({ paneKey: z.string().min(1, 'Missing pane key'), ...ReplyText }),
  z.object({ sessionId: z.string().min(1, 'Missing session id'), ...ReplyText })
])

/** A bot's shared verb in a source, from one of its chats; the cloud reads the ref, the host only who asks. */
export const ConnectorAct = z.object({
  sessionId: z.string().min(1, 'Missing session id'),
  verb: z.enum([...CONNECTOR_ACTION_VERBS, 'capabilities', 'places', 'reply']),
  ref: z.string().min(1).max(2048).optional(),
  args: ConnectorActionArgs.default({})
})

/** `orca bot reply --react`: an emoji on the message that woke the calling bot's run. */
export const ConnectorReact = z.object({
  sessionId: z.string().min(1, 'Missing session id'),
  emoji: z.string().min(1).max(100)
})

const MirrorChat = { sessionId: z.string().min(1, 'Missing session id') }

/** A bot's Slack thread chat: post the owner's next messages there too, or keep them in Orca. */
export const ConnectorSlackMirrorSet = z.object({ ...MirrorChat, on: z.boolean() })

/** One Orca-typed message's post to the thread: Retry, Dismiss or Delete from Slack. */
export const ConnectorSlackMirrorPost = z.object({
  ...MirrorChat,
  itemId: z.string().min(1, 'Missing item id'),
  action: z.enum(['retry', 'dismiss', 'delete'])
})

/** What the cloud says of the chat's thread for its menu. */
export const ConnectorSlackMirrorStatus = z.object(MirrorChat)

const ConnectorDelivery = {
  source: z.enum(CONNECTOR_SOURCES),
  externalId: z.string().min(1, 'Missing external conversation id'),
  /** The caller's id for this delivery; a retry with the same id and payload shares its answer. */
  deliveryId: z.string().min(1, 'Missing delivery id')
}

export const ConnectorStart = z.object({
  ...ConnectorDelivery,
  /** Admitted by the host's connector agent list, so an unsupported one is a refusal, not invalid. */
  agent: z.string().min(1, 'Missing agent'),
  target: AgentLaunchFields.shape.target,
  prompt: z.string().min(1, 'Missing prompt')
})

export const ConnectorSend = z.object({
  ...ConnectorDelivery,
  text: z.string().min(1, 'Missing text')
})

/** Settles the conversation's queued work and stops what its agent is doing. */
export const ConnectorCancel = z.object(ConnectorDelivery)

const ConnectorConversation = {
  source: ConnectorDelivery.source,
  externalId: ConnectorDelivery.externalId
}

export const ConnectorPendingPrompt = z.object(ConnectorConversation)

/** Why `connector.reply` refused; connector_unavailable comes after the host's own retries. */

