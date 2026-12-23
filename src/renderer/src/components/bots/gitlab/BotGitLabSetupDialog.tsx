// @protected-copy: drawn inside the security-surface setup dialog
// "Add connector → GitLab": the server's URL and a personal access token sign this host in, then the bot turns on.
import React, { useState } from 'react'
import { Loader2, Lock } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { DialogFooter } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useTranslate } from '@/i18n/use-translate'
import { GitLabIcon } from '@/components/icons/GitLabIcon'
import { updateBot } from '@/lib/bot-catalog'
import { refreshBotGitLab, useBotGitLab } from '@/lib/bot-gitlab-state'
import { botGitLabCalls } from '@/lib/bot-connector-host-calls'
import type { Bot, BotGitLabLink } from '../../../../../shared/bot-types'
import type { GitLabAccountView } from '../../../../../shared/gitlab/gitlab-connection-types'
import { useBotHostLabel } from '../use-bot-host-label'
import { botErrorMessage } from '../bot-presentation'
import {
  ConnectorMoreLink,
  ConnectorSetupHeader,
  SignedInAs,
  connectorSetupFor,
  useReadOnOpen
} from '../connector-connect-parts'
import { ConnectorSetupDialog, useSetupStepAside } from '../connector-setup-surface'
import { useConnectorSetupOpen } from '@/lib/connector-setup-open'
import { useConfirmationDialog } from '@/components/dismiss/confirmation/confirmation-dialog-context'

export const GITLAB = { id: 'gitlab', Icon: GitLabIcon } as const

/** The server's host, as rows name it. */
function serverHost(baseUrl: string): string {
  try {
    return new URL(baseUrl).host
  } catch {
    return baseUrl
  }
}

function accountWho(account: GitLabAccountView): string {
  return account.name
    ? `${account.name} (@${account.username}) on ${serverHost(account.baseUrl)}`
    : `@${account.username} on ${serverHost(account.baseUrl)}`
}

export function BotGitLabSetupDialog({
  bot,
  open,
  onOpenChange
}: {
  bot: Bot
  open: boolean
  onOpenChange: (open: boolean) => void
}): React.JSX.Element {
  const t = useTranslate()
  const on = useOnAtOpen(bot, open)
  useConnectorSetupOpen('gitlab', open)
  const aside = useSetupStepAside()
  const title = on
    ? t('bots.gitlab.setup.titleOn', '{{name}} in GitLab', { name: bot.name })
    : t('bots.gitlab.setup.title', 'Add {{name}} to GitLab', { name: bot.name })
  return (
    <ConnectorSetupDialog
      open={open}
      onOpenChange={onOpenChange}
      aside={aside}
      connector={GITLAB}
      service="GitLab"
      botName={bot.name}
      waiting={false}
    >
      <BotGitLabSetupFlow bot={bot} on={on} title={title} onClose={() => onOpenChange(false)} />
    </ConnectorSetupDialog>
  )
}

// The bot's own GitLab link as it was when the dialog opened, so turning it on doesn't retitle mid-flow.
function useOnAtOpen(bot: Bot, open: boolean): boolean {
  return useReadOnOpen(open, () => bot.gitlab !== null)
}

function BotGitLabSetupFlow({
  bot,
  on,
  title,
  onClose
}: {
  bot: Bot
  on: boolean
  title: string
  onClose: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const hostName = useBotHostLabel(bot.hostId)
  const confirm = useConfirmationDialog()
  const view = useBotGitLab(bot.hostId)
  const [baseUrl, setBaseUrl] = useState('')
  const [token, setToken] = useState('')
  const [connecting, setConnecting] = useState(false)
  const [connectError, setConnectError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [done, setDone] = useState(false)
  // The account just turned on, named on the done screen.
  const [doneAs, setDoneAs] = useState<string | null>(null)
  // Adding a server while others are connected already.
  const [adding, setAdding] = useState(false)

  const canConnect = Boolean(baseUrl.trim()) && Boolean(token.trim()) && !connecting

  const connectServer = async (): Promise<void> => {
    if (!canConnect) {
      return
    }
    setConnecting(true)
    setConnectError(null)
    const result = await botGitLabCalls(bot.hostId).connect({
      baseUrl: baseUrl.trim(),
      token: token.trim()
    })
    setConnecting(false)
    if (!result.ok) {
      setConnectError(result.error)
      return
    }
    setBaseUrl('')
    setToken('')
    setAdding(false)
    await refreshBotGitLab(bot.hostId)
  }

  const turnOn = async (account: GitLabAccountView): Promise<void> => {
    setSaving(true)
    try {
      const link: BotGitLabLink = {
        baseUrl: account.baseUrl,
        userId: account.userId,
        username: account.username,
        ...(account.name ? { name: account.name } : {})
      }
      await updateBot(bot, { gitlab: link })
      setDoneAs(accountWho(account))
      setDone(true)
    } catch (error) {
      toast.error(botErrorMessage(error))
    } finally {
      setSaving(false)
    }
  }

  const forgetServer = async (account: GitLabAccountView): Promise<void> => {
    const confirmed = await confirm({
      title: t('bots.gitlab.setup.forgetTitle', 'Forget {{place}}?', {
        place: serverHost(account.baseUrl)
      }),
      description: t(
        'bots.gitlab.setup.forgetNote',
        'Orca deletes the personal access token it holds for this server, and {{name}} stops working there.',
        { name: bot.name }
      ),
      confirmLabel: t('bots.gitlab.setup.forgetConfirm', 'Forget'),
      confirmVariant: 'destructive'
    })
    if (!confirmed) {
      return
    }
    await botGitLabCalls(bot.hostId).unlink({ baseUrl: account.baseUrl })
    if (bot.gitlab?.baseUrl === account.baseUrl) {
      await updateBot(bot, { gitlab: null }).catch((error: unknown) =>
        toast.error(botErrorMessage(error))
      )
    }
    await refreshBotGitLab(bot.hostId)
  }

  const closeButton = (
    <Button variant="ghost" onClick={onClose}>
      {t('bots.gitlab.setup.close', 'Close')}
    </Button>
  )
  const addAnother = (
    <ConnectorMoreLink
      more={{
        label: t('bots.gitlab.setup.another', 'Connect another server'),
        onClick: () => setAdding(true)
      }}
    />
  )

  const turnOnRows = (accounts: readonly GitLabAccountView[]): React.JSX.Element => (
    <div className="-mx-3 flex flex-col gap-0.5">
      {accounts.map((account) => (
        <div key={account.baseUrl} className="flex items-center gap-2 px-3 py-1.5">
          <GitLabIcon className="size-4 shrink-0" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">{accountWho(account)}</p>
          </div>
          <Button size="sm" disabled={saving} onClick={() => void turnOn(account)}>
            {t('bots.gitlab.connect.turnOn', 'Turn on {{name}}', { name: bot.name })}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            aria-label={t('bots.gitlab.setup.forgetTitle', 'Forget {{place}}?', {
              place: serverHost(account.baseUrl)
            })}
            onClick={() => void forgetServer(account)}
          >
            {t('bots.gitlab.setup.forget', 'Forget')}
          </Button>
        </div>
      ))}
    </div>
  )

  const form = (
    <form
      className="space-y-3"
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        void connectServer()
      }}
    >
      <div className="space-y-2">
        <Label htmlFor="gitlab-base-url" className="text-xs">
          {t('bots.gitlab.connect.serverUrl', 'GitLab server URL')}
        </Label>
        <Input
          id="gitlab-base-url"
          autoFocus
          placeholder="https://gitlab.example.com"
          value={baseUrl}
          onChange={(event) => {
            setBaseUrl(event.target.value)
            setConnectError(null)
          }}
          disabled={connecting}
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="gitlab-token" className="text-xs">
          {t('bots.gitlab.connect.token', 'Personal access token')}
        </Label>
        <Input
          id="gitlab-token"
          type="password"
          value={token}
          onChange={(event) => {
            setToken(event.target.value)
            setConnectError(null)
          }}
          disabled={connecting}
        />
      </div>
      {connectError ? (
        <p role="alert" className="text-sm text-destructive">
          {connectError}
        </p>
      ) : null}
      <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground/70">
        <Lock className="size-3 shrink-0" />
        {t(
          'bots.gitlab.connect.storage',
          'The token stays on this computer, in the encrypted credential store.'
        )}
      </p>
      <DialogFooter>
        {closeButton}
        <Button type="submit" disabled={!canConnect}>
          {connecting ? (
            <>
              <Loader2 className="size-4 animate-spin" />
              {t('bots.gitlab.connect.verifying', 'Verifying…')}
            </>
          ) : (
            t('bots.gitlab.connect.button', 'Connect GitLab')
          )}
        </Button>
      </DialogFooter>
    </form>
  )

  if (view.status === 'loading') {
    return (
      <>
        <ConnectorSetupHeader
          connector={GITLAB}
          title={title}
          intro={connectorSetupFor(bot, hostName)}
        />
        <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" />
          {t('bots.gitlab.setup.checking', 'Checking GitLab…')}
        </p>
      </>
    )
  }
  if (view.status === 'failed') {
    return (
      <>
        <ConnectorSetupHeader
          connector={GITLAB}
          title={title}
          intro={connectorSetupFor(bot, hostName)}
        />
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">{view.error}</p>
          <DialogFooter>
            {closeButton}
            <Button onClick={() => void refreshBotGitLab(bot.hostId)}>
              {t('bots.gitlab.setup.retry', 'Try again')}
            </Button>
          </DialogFooter>
        </div>
      </>
    )
  }
  const accounts = view.gitlab.accounts
  // The bot's server whose token this host no longer holds: reconnect it.
  const botServer = bot.gitlab
    ? accounts.find((account) => account.baseUrl === bot.gitlab?.baseUrl)
    : undefined
  const header = (
    <ConnectorSetupHeader
      connector={GITLAB}
      title={
        done ? t('bots.gitlab.setup.isOn', '{{name}} is on GitLab', { name: bot.name }) : title
      }
      intro={connectorSetupFor(bot, hostName)}
      line={
        done && doneAs ? (
          <SignedInAs
            who={doneAs}
            onNotYou={() => {
              const account = accounts.find((entry) => accountWho(entry) === doneAs)
              if (account) {
                void forgetServer(account)
              }
            }}
          />
        ) : botServer ? (
          <SignedInAs who={accountWho(botServer)} onNotYou={() => void forgetServer(botServer)} />
        ) : undefined
      }
      done={done}
    />
  )
  const body = done ? (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        {t(
          'bots.gitlab.setup.doneNote',
          'The sign-in works now; GitLab events and automations arrive in a later update.'
        )}
      </p>
      <DialogFooter>
        <Button autoFocus onClick={onClose}>
          {t('bots.gitlab.setup.finish', 'Done')}
        </Button>
      </DialogFooter>
    </div>
  ) : adding || accounts.length === 0 ? (
    form
  ) : on && botServer ? (
    <div className="space-y-4">
      {addAnother}
      <DialogFooter>
        <Button autoFocus onClick={onClose}>
          {t('bots.gitlab.setup.finish', 'Done')}
        </Button>
      </DialogFooter>
    </div>
  ) : (
    <div className="space-y-4">
      <p className="text-sm">
        {t('bots.gitlab.connect.pickServer', 'Choose the GitLab server {{name}} works on.', {
          name: bot.name
        })}
      </p>
      {turnOnRows(accounts)}
      {addAnother}
    </div>
  )
  return (
    <>
      {header}
      {body}
    </>
  )
}
