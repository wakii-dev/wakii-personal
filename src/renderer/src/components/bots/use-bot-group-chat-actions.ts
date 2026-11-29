// Stop / reply / composer transport for a bot group room: split out of BotGroupChat so the
// component stays under the max-lines gate; behavior is unchanged.
import { folderWorkspaceKey } from '../../../../shared/workspace/identity/workspace-scope'
import { botGroupReplyDraft } from '../../../../shared/bots/bot-group-mentions'
import type { BotGroupMessage } from '../../../../shared/bots/bot-group-schema'
import { callBotRpc } from '@/lib/bot-hosts'
import { translate } from '@/i18n/i18n'
import { useTranslate } from '@/i18n/use-translate'
import type { RefObject } from 'react'
import type { NativeChatComposerHandle } from '../native-chat/composer/native-chat-composer-types'
import type { NativeChatStructuredComposerTransport } from '../native-chat/composer/submit/native-chat-structured-composer-transport'
import { toast } from 'sonner'
import {
  readNativeChatDraftCache,
  writeNativeChatDraftCache
} from '../native-chat/drafts/native-chat-draft-views'
import { createNonSecureContextUuid as createBrowserUuid } from '../../../../shared/identifiers/non-secure-context-uuid'
import type { Bot } from '../../../../shared/bot-types'
import type { BotGroup } from '../../../../shared/bots/bot-group-schema'

const NO_OPTIONS: NativeChatStructuredComposerTransport['optionsSurface'] = {
  getSnapshot: () => [],
  subscribe: () => () => {},
  setOption: async () => ({ snapshot: [] }),
  invokeAction: async () => ({ snapshot: [] })
}

export type BotGroupChatActionsInput = {
  group:
    | Pick<BotGroup, 'id' | 'revision' | 'folderWorkspaceId' | 'members' | 'replyMode' | 'hostId'>
    | undefined
  roomId: string
  threadId: string | undefined
  bots: readonly Bot[]
  sending: boolean
  setSending: (sending: boolean) => void
  setError: (error: string | null) => void
  chosen?: {
    capturePresentation?: () => () => boolean
    optionSurface?: NativeChatStructuredComposerTransport['optionsSurface']
    optionSnapshot?: readonly unknown[]
  }
  apply: (event: { kind: 'sent'; message: BotGroupMessage }) => void
  follow: { jumpToLatest: () => void }
  composerRef: RefObject<NativeChatComposerHandle | null>
}

export function useBotGroupChatActions(input: BotGroupChatActionsInput): {
  stop: (botId?: string) => void
  reply: (botId: string) => void
  transport: NativeChatStructuredComposerTransport
} {
  const {
    group,
    roomId,
    threadId,
    bots,
    sending,
    setSending,
    setError,
    chosen,
    apply,
    follow,
    composerRef
  } = input
  const t = useTranslate()
  const stop = (botId?: string): void => {
    if (!group) {
      return
    }
    void callBotRpc<{ results: { ok: boolean; refusal?: { message: string } }[] }>(
      group,
      'bots.groups.stop',
      { groupId: group.id, botId, threadId }
    )
      .then(({ results }) => {
        for (const result of results) {
          if (!result.ok) {
            toast.error(
              result.refusal?.message ??
                translate('bots.groups.stopCouldNotBeConfirmed', 'Stop could not be confirmed.')
            )
          }
        }
      })
      .catch((error: unknown) => toast.error(String(error)))
  }
  const reply = (botId: string): void => {
    if (!group) {
      return
    }
    const scope = `bot-group:${roomId}`
    writeNativeChatDraftCache(
      scope,
      botGroupReplyDraft(botId, readNativeChatDraftCache(scope), group, bots)
    )
    composerRef.current?.focus()
  }
  const transport: NativeChatStructuredComposerTransport = {
    runtime: 'local',
    sessionId: `bot-group:${roomId}`,
    runtimeEnvironmentId: null,
    capturePresentation: chosen?.capturePresentation ?? (() => () => true),
    acceptsImages: false,
    worktreeId: group && folderWorkspaceKey(group.folderWorkspaceId),
    optionsSurface: chosen?.optionSurface ?? NO_OPTIONS,
    optionSnapshot: (chosen?.optionSnapshot ??
      []) as NativeChatStructuredComposerTransport['optionSnapshot'],
    sendOut: sending,
    send: async (text, attachments) => {
      if (!group || sending) {
        return false
      }
      if (attachments.length) {
        setError('Group messages currently support text only.')
        return false
      }
      setSending(true)
      try {
        const { message } = await callBotRpc<{ message: BotGroupMessage }>(
          group,
          'bots.groups.send',
          {
            groupId: group.id,
            threadId,
            revision: group.revision,
            messageId: createBrowserUuid(),
            text
          }
        )
        apply({ kind: 'sent', message })
        follow.jumpToLatest()
        setError(null)
        return true
      } catch (error) {
        setError(error instanceof Error ? error.message : String(error))
        return false
      } finally {
        setSending(false)
      }
    },
    dispatchCommand: async (text) =>
      text.startsWith('/')
        ? {
            handled: true,
            accepted: false,
            error: t(
              'bots.groups.useEachBotSNativeSessionForCommands',
              'Use each bot’s native session for commands.'
            )
          }
        : { handled: false, accepted: false, error: null },
    onError: setError
  }
  return { stop, reply, transport }
}
