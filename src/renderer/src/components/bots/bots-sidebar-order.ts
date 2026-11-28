import { callBotRpc } from '@/lib/bot-hosts'
import { updateBot } from '@/lib/bot-catalog'
import { readBotHostState } from '@/lib/bot-catalog-snapshot'
import { toast } from 'sonner'
import { botErrorMessage } from './bot-presentation'
import type { BotGroup } from '../../../../shared/bots/bot-group'
import type { BotSidebarEntry } from '../../../../shared/bots/bot-sidebar-entries'
import type { Bot } from '../../../../shared/bot-types'
import type { FolderWorkspace } from '../../../../shared/folder-workspaces/folder-workspace-types'

type SidebarEntry = BotSidebarEntry<Bot, BotGroup, FolderWorkspace>

/** Save one sidebar row's new order: groups reorder on their host, bots on their record. A
 *  disconnected server's rows keep their place; a first drop doesn't write to them. */
export function commitBotSidebarOrder(
  entries: readonly SidebarEntry[],
  id: string,
  sidebarOrder: number
): void {
  const entry = entries.find((candidate) => candidate.id === id)
  if (
    !entry ||
    readBotHostState((entry.kind === 'bot' ? entry.bot : entry.group).hostId) !== 'live'
  ) {
    return
  }
  const saved =
    entry.kind === 'group'
      ? callBotRpc(entry.group, 'bots.groups.reorder', { groupId: entry.group.id, sidebarOrder })
      : updateBot(entry.bot, { sidebarOrder })
  saved.catch((error: unknown) => toast.error(botErrorMessage(error)))
}
