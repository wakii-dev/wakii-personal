// On <bot>: every route the bot has, in name order, each with Manage.
import React from 'react'
import { Webhook } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import type { BotToolApp } from '../../../../../shared/bots/bot-connector-entries'
import { botToolSubtitle, botToolTitle } from '../../../../../shared/bots/bot-tool-labels'
import { directAppLine, matchesAppQuery } from './bot-app-catalog'
import { BotAppCaption, BotAppLogo, BotAppRow } from './BotAppRow'
import { BotToolLogo } from './BotToolLogo'
import { ManageButton, type DirectRow } from './BotAppsRows'

/** On <bot>: every route the bot has, in name order, each with Manage. */
export function BotAppsMineList({
  botName,
  query,
  direct,
  renderDirect,
  byUrl,
  webhooks,
  composio,
  onManage,
  empty
}: {
  botName: string
  query: string
  direct: readonly DirectRow[]
  renderDirect: (row: DirectRow) => React.ReactNode
  /** The apps the bot has that were added by URL. */
  byUrl: readonly BotToolApp[]
  webhooks: boolean
  /** The bot's Composio sign-ins: the app and who it signed in as. */
  composio: readonly { slug: string; name: string; line: string }[]
  onManage: () => void
  empty: React.ReactNode
}): React.JSX.Element {
  const t = useTranslate()
  const webhooksName = t('bots.webhooks.name', 'Webhooks')
  const rows = [
    ...direct
      .filter((row) => matchesAppQuery(query, row.name, directAppLine(row.app)))
      .map((row) => ({ name: row.name, node: renderDirect(row) })),
    ...byUrl
      .map(({ tool }) => ({ tool, name: botToolTitle(tool.name), line: botToolSubtitle(tool) }))
      .filter((app) => matchesAppQuery(query, app.name, app.line))
      .map((app) => ({
        name: app.name,
        node: (
          <BotAppRow
            key={`tool:${app.tool.name}`}
            logo={<BotToolLogo name={app.tool.name} detail={app.tool.detail} />}
            name={app.name}
            line={app.line}
            action={<ManageButton name={app.name} onClick={onManage} />}
          />
        )
      })),
    ...(webhooks && matchesAppQuery(query, webhooksName)
      ? [
          {
            name: webhooksName,
            node: (
              <BotAppRow
                key="webhooks"
                logo={<BotAppLogo icon={<Webhook className="size-5" />} />}
                name={webhooksName}
                line={t('bots.apps.webhooks.line', 'Events from any tool or script')}
                action={<ManageButton name={webhooksName} onClick={onManage} />}
              />
            )
          }
        ]
      : []),
    ...composio
      .filter((app) => matchesAppQuery(query, app.name, app.line))
      .map((app) => ({
        name: app.name,
        node: (
          <BotAppRow
            key={`composio:${app.slug}`}
            logo={<BotAppLogo slug={app.slug} />}
            name={app.name}
            tag={t('bots.apps.viaComposio', 'via Composio')}
            line={app.line}
            action={<ManageButton name={app.name} onClick={onManage} />}
          />
        )
      }))
  ].sort((a, b) => a.name.localeCompare(b.name))
  if (rows.length === 0) {
    return <>{empty}</>
  }
  const title = t('bots.apps.onBot', 'On {{bot}}', { bot: botName })
  return (
    <section aria-label={title}>
      <BotAppCaption title={title} count={rows.length} />
      <ul className="flex flex-col">{rows.map((row) => row.node)}</ul>
    </section>
  )
}
