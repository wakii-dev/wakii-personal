import React, { useState } from 'react'
import { toast } from 'sonner'
import { useConfirmationDialog } from '@/components/dismiss/confirmation/confirmation-dialog-context'
import { GitLabIcon } from '@/components/icons/GitLabIcon'
import { BotAppBrandLogo } from '../apps/BotAppBrandLogo'
import { useTranslate } from '@/i18n/use-translate'
import { updateBot } from '@/lib/bot-catalog'
import { type BotGitLabView, useBotGitLab } from '@/lib/bot-gitlab-state'
import type { Bot } from '../../../../../shared/bot-types'
import { BotConnectorDetails, BotConnectorRowFrame } from '../BotConnectorRow'
import { connectorAddAccessLabel } from '../bot-connectors'
import { useConnectorSetup } from '../ConnectorSetupDialogs'
import type { BotConnectorTitle } from '../bot-connector-titles'
import { botErrorMessage } from '../bot-presentation'
import { BotGitLabSetupDialog } from './BotGitLabSetupDialog'

export function serverHost(baseUrl: string): string {
  try {
    return new URL(baseUrl).host
  } catch {
    return baseUrl
  }
}

/** One GitLab row's state, for the row. */
export function gitLabCardFace(
  bot: Pick<Bot, 'gitlab'>,
  view: BotGitLabView
): { description: string; needsOwner: boolean } {
  const host = bot.gitlab ? serverHost(bot.gitlab.baseUrl) : 'GitLab'
  if (view.status !== 'ready') {
    return { description: host, needsOwner: false }
  }
  const live = bot.gitlab
    ? view.gitlab.accounts.find((account) => account.baseUrl === bot.gitlab?.baseUrl)
    : undefined
  return { description: host, needsOwner: Boolean(bot.gitlab && !live) }
}

/** Settings › Bots › Connectors › GitLab: the bot's GitLab server and its sign-in state. */
export function BotGitLabCard({
  bot,
  title,
  defaultOpen
}: {
  bot: Bot
  /** The row's title from the bot's connector list; see botConnectorTitles. */
  title?: BotConnectorTitle
  defaultOpen?: boolean
}): React.JSX.Element {
  const t = useTranslate()
  const confirm = useConfirmationDialog()
  const view = useBotGitLab(bot.hostId)
  const face = gitLabCardFace(bot, view)
  const [setupOpen, setSetupOpen] = useState(false)
  // Another server, through the same setup as Add connector.
  const addAccess = useConnectorSetup(bot)

  const remove = async (): Promise<void> => {
    const place = bot.gitlab ? serverHost(bot.gitlab.baseUrl) : 'GitLab'
    const confirmed = await confirm({
      title: t('bots.gitlab.connection.removeFromTitle', 'Remove {{name}} from {{place}}?', {
        name: bot.name,
        place
      }),
      description: t(
        'bots.gitlab.connection.removeNote',
        'The bot stops working on this GitLab server. The sign-in itself stays, until you forget it in Add connector.'
      ),
      confirmLabel: t('bots.gitlab.connection.removeConfirm', 'Remove'),
      confirmVariant: 'destructive'
    })
    if (confirmed) {
      await updateBot(bot, { gitlab: null }).catch((error: unknown) =>
        toast.error(botErrorMessage(error))
      )
    }
  }

  return (
    <BotConnectorRowFrame
      icon={null}
      logo={<BotAppBrandLogo app={{ id: 'gitlab', Icon: GitLabIcon }} />}
      name={title ?? 'GitLab'}
      defaultOpen={defaultOpen}
      description={face.description}
      status={
        face.needsOwner
          ? {
              label: t('settings.bots.gitlabStatus.unlinked', 'Not signed in'),
              tone: 'attention'
            }
          : null
      }
      fix={
        face.needsOwner
          ? {
              label: t('bots.linear.connection.finishSetup', 'Finish setup'),
              onClick: () => setSetupOpen(true)
            }
          : null
      }
      actions={{
        add: { label: connectorAddAccessLabel('gitlab'), onClick: () => addAccess.start('gitlab') },
        remove: {
          label: t('bots.connector.removeFrom', 'Remove from {{place}}…', {
            place: bot.gitlab ? serverHost(bot.gitlab.baseUrl) : 'GitLab'
          }),
          onSelect: () => void remove()
        }
      }}
    >
      <BotConnectorDetails
        rows={[
          {
            label: t('bots.gitlab.connection.actsAs', 'Who it works as'),
            value: bot.gitlab
              ? t('bots.gitlab.connection.asYou', 'You (@{{username}}) on {{host}}.', {
                  username: bot.gitlab.username,
                  host: serverHost(bot.gitlab.baseUrl)
                })
              : t('bots.gitlab.connection.notConnected', 'Connect GitLab first.')
          }
        ]}
      />
      <BotGitLabSetupDialog bot={bot} open={setupOpen} onOpenChange={setSetupOpen} />
      {addAccess.dialogs}
    </BotConnectorRowFrame>
  )
}
