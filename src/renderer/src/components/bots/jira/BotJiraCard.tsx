// Settings › Bots › Connectors › Jira: the bot's Jira site, with sign-in and removal.
import React, { useState } from 'react'
import { toast } from 'sonner'
import { useConfirmationDialog } from '@/components/dismiss/confirmation/confirmation-dialog-context'
import { JiraIcon } from '@/components/icons/JiraIcon'
import { useAppStore } from '@/store'
import { useTranslate } from '@/i18n/use-translate'
import { updateBot } from '@/lib/bot-catalog'
import { BotAppBrandLogo } from '../apps/BotAppBrandLogo'
import type { BotJiraLink, Bot } from '../../../../../shared/bot-types'
import { BotConnectorRowFrame, type BotConnectorActions } from '../BotConnectorRow'
import type { BotConnectorTitle } from '../bot-connector-titles'
import { botErrorMessage } from '../bot-presentation'
import { BotJiraSetupDialog } from './BotJiraSetupDialog'

function jiraSiteLabel(link: BotJiraLink): string {
  try {
    return link.siteName ?? new URL(link.siteUrl).host
  } catch {
    return link.siteUrl
  }
}

/** Settings › Bots › Connectors › Jira: the bot's Jira site row. */
export function BotJiraCard({
  bot,
  jira,
  title,
  defaultOpen
}: {
  bot: Bot
  jira: BotJiraLink
  /** The row's title from the bot's connector list; see botConnectorTitles. */
  title?: BotConnectorTitle
  defaultOpen?: boolean
}): React.JSX.Element {
  const t = useTranslate()
  const confirm = useConfirmationDialog()
  const jiraStatus = useAppStore((s) => s.jiraStatus)
  const [setupOpen, setSetupOpen] = useState(false)
  const place = jiraSiteLabel(jira)
  const signedIn = (jiraStatus.sites ?? []).some((site) => site.id === jira.siteId)

  const remove = async (): Promise<void> => {
    const confirmed = await confirm({
      title: t('bots.jira.connection.removeFromTitle', 'Remove {{name}} from {{place}}?', {
        name: bot.name,
        place
      }),
      description: t(
        'bots.jira.connection.removeNote',
        'The bot no longer has this Jira site. The sign-in itself stays in Settings › Integrations.'
      ),
      confirmLabel: t('bots.connector.remove', 'Remove'),
      confirmVariant: 'destructive'
    })
    if (confirmed) {
      await updateBot(bot, { jira: null }).catch((error: unknown) =>
        toast.error(botErrorMessage(error))
      )
    }
  }

  const actions: BotConnectorActions = {
    add: {
      label: t('bots.connectors.addAnotherJiraSite', 'Add another site'),
      onClick: () => setSetupOpen(true)
    },
    remove: {
      label: t('bots.connector.removeFrom', 'Remove from {{place}}…', { place }),
      onSelect: () => void remove()
    }
  }
  return (
    <BotConnectorRowFrame
      icon={null}
      logo={<BotAppBrandLogo app={{ id: 'jira', Icon: JiraIcon }} />}
      name={title ?? 'Jira'}
      description={place}
      status={
        signedIn
          ? null
          : {
              label: t('bots.jira.connection.signedOut', 'Sign in again'),
              tone: 'attention'
            }
      }
      fix={
        signedIn
          ? null
          : {
              label: t('bots.jira.connection.signIn', 'Sign in'),
              onClick: () => setSetupOpen(true)
            }
      }
      actions={actions}
      defaultOpen={defaultOpen}
    >
      <BotJiraSetupDialog bot={bot} open={setupOpen} onOpenChange={setSetupOpen} />
    </BotConnectorRowFrame>
  )
}
