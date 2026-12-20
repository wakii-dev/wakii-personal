// Add to <bot>: every app the bot can be given, in one wide dialog with a category rail. Each app is
// listed once under its direct route; Composio's apps have a section of their own. Add opens the app's
// setup: Orca's own connector dialogs, the Composio account and sign-in, Webhooks, or an app by URL.
import React from 'react'
import { DialogTitle } from '@/components/ui/dialog'
import { useTranslate } from '@/i18n/use-translate'
import { useAppStore } from '@/store'
import { openBotHome } from '@/lib/bot-catalog'
import type { BotConnector } from './bot-connectors'
import { BotAppsCatalog, type BotAppsStep } from './apps/BotAppsCatalog'
import type { Bot } from '../../../../shared/bot-types'

export type BotConnectorId = BotConnector['id']

/** What a connector does for a bot, as Add connector and the chat's Connect card word it. */
export function connectorDescription(id: BotConnectorId): string {
  switch (id) {
    case 'webhooks':
      return translate(
        'bots.connectors.webhooks',
        'Let any tool or script start the bot with a web request. Set up in chat.'
      )
    case 'slack':
      return translate(
        'bots.connectors.slack',
        'Chat with the bot from Slack channels and direct messages.'
      )
    case 'discord':
      return translate(
        'bots.connectors.discord',
        'Chat with the bot from Discord channels, threads, and direct messages.'
      )
    case 'imessage':
      return translate('bots.imessage.description', 'Chat through iMessage on a Mac.')
    case 'telegram':
      return translate(
        'bots.connectors.telegram',
        'Chat with the bot from Telegram groups, forum topics, and direct messages.'
      )
    case 'lark':
      return translate(
        'bots.connectors.lark',
        'Chat with the bot from Feishu or Lark groups and direct messages.'
      )
    case 'google':
      return translate(
        'bots.connectors.google',
        'Let the bot work in your Gmail, Calendar and Drive, and start automations on new mail.'
      )
    case 'linear':
      return translate(
        'bots.connectors.linear',
        'Hand the bot issues by @mentioning or assigning it, and start automations on Linear events.'
      )
    case 'jira':
      return translate(
        'bots.connectors.jira',
        'Give the bot access to a Jira site, a company Atlassian cloud or self-hosted instance.'
      )
    case 'github':
      return translate(
        'bots.connectors.github',
        'Hand the bot work by @mentioning it, and start automations on GitHub events.'
      )
    case 'gitlab':
      return translate(
        'bots.connectors.gitlab',
        'Sign in to a self-hosted or gitlab.com server with a personal access token; events arrive in a later update.'
      )
  }
}

/** The bot page's Connectors tab; from inside Settings, which lists them too, the dialog only closes. */
export function manageConnectors(bot: Bot): void {
  const { activeView, setRightSidebarTab, setRightSidebarOpen } = useAppStore.getState()
  if (activeView === 'settings' || !openBotHome(bot)) {
    return
  }
  setRightSidebarTab('bot-connectors')
  setRightSidebarOpen(true)
}

export function AddConnectorDialogBody({
  step,
  setStep,
  googleStep,
  setGoogleStep,
  bot,
  open,
  onOpenChange,
  onAdd
}: {
  step: BotAppsStep | null
  setStep: (step: BotAppsStep | null) => void
  googleStep: boolean
  setGoogleStep: (value: boolean) => void
  bot: Bot
  open: boolean
  onOpenChange: (open: boolean) => void
  onAdd: (connector: BotConnectorId) => void
}): React.JSX.Element {
  const t = useTranslate()
  // Google signed in on the bot's host: its Add continues here, on which accounts the bot may use.
  const googleSignedIn = useGoogleSignedInFor(bot, open)
  const title = t('bots.apps.addAppsTitle', 'Add apps to {{bot}}', { bot: bot.name })
  return (
    <>
      {step !== null || googleStep ? <DialogTitle className="sr-only">{title}</DialogTitle> : null}
      {open && googleStep ? (
        <GoogleAccountsStep
          bot={bot}
          onBack={() => setGoogleStep(false)}
          onClose={() => {
            onOpenChange(false)
            setGoogleStep(false)
          }}
        />
      ) : open ? (
        <BotAppsCatalog
          bot={bot}
          title={title}
          onOpenChange={(next) => {
            onOpenChange(next)
            if (!next) {
              setStep(null)
            }
          }}
          onManage={() => {
            onOpenChange(false)
            setStep(null)
            manageConnectors(bot)
          }}
          onAdd={(connector) =>
            connector === 'google' && googleSignedIn ? setGoogleStep(true) : onAdd(connector)
          }
          step={step}
          setStep={setStep}
        />
      ) : null}
    </>
  )
}
