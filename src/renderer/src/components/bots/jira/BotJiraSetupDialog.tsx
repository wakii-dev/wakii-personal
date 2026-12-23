// "Add connector → Jira": the owner signs in to a Jira site (site URL, email, API token), then the
// bot is linked to it. The sign-in itself is the Integrations dialog; this only links the bot after.
import { toast } from 'sonner'
import { useAppStore } from '@/store'
import { useTranslate } from '@/i18n/use-translate'
import { updateBot } from '@/lib/bot-catalog'
import { useConnectorSetupOpen } from '@/lib/connector-setup-open'
import { JiraConnectDialog } from '@/components/integrations/task-trackers/jira-connect-dialog'
import { botErrorMessage } from '../bot-presentation'
import type { Bot } from '../../../../../shared/bot-types'

export function BotJiraSetupDialog({
  bot,
  open,
  onOpenChange
}: {
  bot: Bot
  open: boolean
  onOpenChange: (open: boolean) => void
}): React.JSX.Element {
  const t = useTranslate()
  useConnectorSetupOpen('jira', open)
  const link = async (): Promise<void> => {
    await useAppStore.getState().checkJiraConnection()
    const { jiraStatus } = useAppStore.getState()
    const site =
      jiraStatus.sites?.find((entry) => entry.id === jiraStatus.activeSiteId) ??
      jiraStatus.sites?.[0]
    if (!site) {
      toast.error(t('bots.jira.link.missingSite', 'Jira is signed in, but no site was found.'))
      return
    }
    try {
      await updateBot(bot, {
        jira: {
          siteId: site.id,
          siteUrl: site.siteUrl,
          siteName: site.displayName,
          accountId: site.accountId
        }
      })
    } catch (error) {
      toast.error(botErrorMessage(error))
    }
  }
  return (
    <JiraConnectDialog open={open} onOpenChange={onOpenChange} onConnected={() => void link()} />
  )
}
