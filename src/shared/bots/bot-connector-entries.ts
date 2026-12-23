import { slackRows } from './bot-slack-setup-teams'
import type { IMessageCard } from '../connector-imessage-contract'
// A bot's connectors as one list: each Slack workspace, Linear workspace and GitHub org it is in,
// Google, Webhooks, the apps it signed in to through Composio, and the apps it has as tools. The
// desktop and the phone both list these rows, each from what its own reads say of every service.
import {
  botDiscordServers,
  botLarkApps,
  botLarkServiceName,
  botLinearWorkspaces,
  botTelegramBots,
  botTelegramHandle,
  type Bot,
  type BotDiscordServer,
  type BotJiraLink,
  type BotLarkApp,
  type BotLinear,
  type BotTelegramLink
} from '../bot-types'
import type { BotOwnTool, BotToolProblem } from '../bot-tools'
import type { ComposioConnection } from '../composio/composio-apps'
import { composioAppName } from '../composio/composio-curated-apps'
import type { ConnectorGitHubInstallation } from '../connector-bot-github-contract'
import { botToolSubtitle, botToolTitle } from './bot-tool-labels'
import {
  botToolAppEntryKey,
  botToolAppNeedsOwner,
  botToolAppsOf,
  type AppTool,
  type BotToolApp,
  type ComposioProblem,
  type ComposioSignIn
} from './bot-tool-app-entries'
import {
  botConnectorTitles,
  type BotConnectorTitle,
  type BotConnectorTitleParts
} from './bot-connector-titles'

type UntitledEntry<Connection, Tool extends AppTool> = { key: string; needsOwner: boolean } & (
  | {
      kind: 'slack'
      /** None: its app was removed, but its Slack people remain. */ teamId?: string
      /** Its app is installed but needs Slack's update, not a sign-in. */ updateNeeded?: true
    }
  | { kind: 'linear'; linear: BotLinear }
  | { kind: 'jira'; jira: BotJiraLink }
  | { kind: 'discord'; discord: BotDiscordServer }
  | { kind: 'imessage'; imessage: IMessageCard }
  | { kind: 'telegram'; telegram: BotTelegramLink }
  | { kind: 'lark'; lark: BotLarkApp }
  | {
      kind: 'github'
      /** None: GitHub as a whole, until it is linked and installed. */ installation?: ConnectorGitHubInstallation
    }
  | { kind: 'google' }
  | { kind: 'gitlab' }
  | { kind: 'webhooks' }
  | { kind: 'composio'; connection: Connection; problem: ComposioProblem }
  /** An app the bot has as a tool: one Add to <bot> lists, or one added by URL. */
  | ({ kind: 'app' } & BotToolApp<Tool>)
  /** Composio is in trouble and no sign-ins are known yet: one row to fix it. */
  | { kind: 'composio-problem'; problem: Exclude<ComposioProblem, null> }
)

/** One row; its title tells it from the bot's other rows of the same service. */
export type BotConnectorEntry<
  Connection extends ComposioSignIn = ComposioConnection,
  Tool extends AppTool = BotOwnTool
> = UntitledEntry<Connection, Tool> & { title: BotConnectorTitle }

/** What each side's reads say of the bot's services, as the list needs it. */
export type BotConnectorFacts<Connection extends ComposioSignIn, Tool extends AppTool> = {
  slack: (teamId: string) => {
    /** Null until its installed workspace is read. */ workspace: string | null
    needsOwner: boolean
    updateNeeded: boolean
  }
  linearNeedsOwner: (workspace: BotLinear) => boolean
  discordNeedsOwner?: (server: BotDiscordServer) => boolean
  telegramNeedsOwner?: (tg: BotTelegramLink) => boolean
  larkNeedsOwner?: (app: BotLarkApp) => boolean
  gitlabNeedsOwner?: () => boolean
  /** iMessage's card when it answers for this bot; the bot's own record doesn't say. */
  imessage?: IMessageCard | null
  github: {
    /** The orgs Orca is installed in where the host is linked; none until read. */
    installations: readonly ConnectorGitHubInstallation[]
    /** GitHub as a whole needs the owner (shown while no org is). */ needsOwner: boolean
  }
  /** Null until read. */
  google: { emails: readonly string[] } | null
  composio: {
    /** The host's ComposioKeyState (the phone reads it as any string); undefined until read. */
    key: string | undefined
    added: boolean
    /** The last read of the sign-ins failed. */ unread: boolean
    /** Last known when a read fails. */ connections: readonly Connection[]
  }
  /** Null until read. */
  tools: {
    own: readonly Tool[]
    problems: Readonly<Record<string, BotToolProblem>>
  } | null
  words: { webhooks: string; viaComposio: string; composioApps: string; titleSeparator: string }
}

type ConnectorBot = Pick<
  Bot,
  | 'slack'
  | 'slackApps'
  | 'slackPending'
  | 'linear'
  | 'linearWorkspaces'
  | 'jira'
  | 'discordServers'
  | 'telegramBots'
  | 'larkApps'
  | 'members'
  | 'github'
  | 'gitlab'
  | 'google'
  | 'jira'
>

/** The list itself, in the order both sides draw it. */
export function botConnectorEntries<Connection extends ComposioSignIn, Tool extends AppTool>(
  bot: ConnectorBot,
  facts: BotConnectorFacts<Connection, Tool>
): BotConnectorEntry<Connection, Tool>[] {
  const { words, imessage } = facts
  const entries: UntitledEntry<Connection, Tool>[] = []
  const parts: BotConnectorTitleParts[] = []
  const add = (
    entry: UntitledEntry<Connection, Tool>,
    title: Omit<BotConnectorTitleParts, 'key'>
  ) => {
    entries.push(entry)
    parts.push({ key: entry.key, ...title })
  }
  const slack = slackRows(bot)
  for (const teamId of slack.teamIds) {
    const face = facts.slack(teamId)
    add(
      {
        kind: 'slack',
        key: `slack:${teamId}`,
        teamId,
        needsOwner: face.needsOwner,
        ...(face.updateNeeded ? { updateNeeded: true as const } : {})
      },
      { service: 'Slack', place: face.workspace }
    )
  }
  // People added in Slack stay listed even after the app is removed, so they can be removed too.
  if (slack.peopleOnly) {
    add({ kind: 'slack', key: 'slack', needsOwner: false }, { service: 'Slack' })
  }
  for (const workspace of botLinearWorkspaces(bot)) {
    add(
      {
        kind: 'linear',
        key: `linear:${workspace.workspaceId}`,
        linear: workspace,
        needsOwner: facts.linearNeedsOwner(workspace)
      },
      { service: 'Linear', place: workspace.workspaceName }
    )
  }
  for (const server of botDiscordServers(bot)) {
    add(
      {
        kind: 'discord',
        key: `discord:${server.guildId}`,
        discord: server,
        needsOwner: facts.discordNeedsOwner?.(server) ?? false
      },
      { service: 'Discord', place: server.guildName }
    )
  }
  for (const tg of botTelegramBots(bot)) {
    add(
      {
        kind: 'telegram',
        key: `telegram:${tg.telegramBotId}`,
        telegram: tg,
        needsOwner: facts.telegramNeedsOwner?.(tg) ?? false
      },
      { service: 'Telegram', place: botTelegramHandle(tg) }
    )
  }
  for (const app of botLarkApps(bot)) {
    add(
      {
        kind: 'lark',
        key: `lark:${app.appId}`,
        lark: app,
        needsOwner: facts.larkNeedsOwner?.(app) ?? false
      },
      {
        service: botLarkServiceName(app),
        place: app.tenantName ?? null,
        hints: [app.botName, app.appId]
      }
    )
  }
  if (bot.jira) {
    let jiraHost = bot.jira.siteUrl
    try {
      jiraHost = new URL(bot.jira.siteUrl).host
    } catch {
      jiraHost = bot.jira.siteUrl
    }
    add(
      { kind: 'jira', key: `jira:${bot.jira.siteId}`, jira: bot.jira, needsOwner: false },
      { service: 'Jira', place: bot.jira.siteName ?? jiraHost }
    )
  }
  if (bot.github) {
    const removed = bot.github.removedInstallationIds ?? []
    const orgs = facts.github.installations.filter(
      (entry) => !removed.includes(entry.installationId)
    )
    for (const installation of orgs) {
      add(
        {
          kind: 'github',
          key: `github:${installation.installationId}`,
          installation,
          needsOwner: false
        },
        { service: 'GitHub', place: installation.accountLogin }
      )
    }
    if (orgs.length === 0) {
      add(
        { kind: 'github', key: 'github', needsOwner: facts.github.needsOwner },
        { service: 'GitHub' }
      )
    }
  }
  if (bot.gitlab) {
    let gitlabHost = bot.gitlab.baseUrl
    try {
      gitlabHost = new URL(bot.gitlab.baseUrl).host
    } catch {
      gitlabHost = bot.gitlab.baseUrl
    }
    add(
      { kind: 'gitlab', key: 'gitlab', needsOwner: facts.gitlabNeedsOwner?.() ?? false },
      { service: 'GitLab', place: gitlabHost }
    )
  }
  if (bot.google === true && facts.google) {
    const { emails } = facts.google
    // One row for every account, so it names none unless another row is also Google.
    add(
      { kind: 'google', key: 'google', needsOwner: emails.length === 0 },
      { service: 'Google', hints: [emails.join(', ')] }
    )
  }
  // Shown once the bot has a hook; its row hides itself until then.
  add({ kind: 'webhooks', key: 'webhooks', needsOwner: false }, { service: words.webhooks })
  const { composio } = facts
  const problem: ComposioProblem =
    composio.key === 'rejected' || composio.key === 'unreadable'
      ? 'key'
      : composio.unread
        ? 'unread'
        : null
  // Last known when the key or a read fails, so the apps stay listed with what to fix.
  const signIns = composio.connections.filter(
    // A sign-in still under way finishes in the browser; Add a connector shows it waiting.
    (connection) => connection.status !== 'pending'
  )
  for (const connection of signIns) {
    add(
      {
        kind: 'composio',
        key: `composio:${connection.id ?? `${connection.app}:${connection.label ?? ''}`}`,
        connection,
        problem,
        needsOwner: problem !== null || connection.status !== 'active'
      },
      {
        service: composioAppName(connection.app, connection.name),
        hints: [words.viaComposio, connection.label]
      }
    )
  }
  // Nothing known to list, but the bot uses Composio: one row says what's wrong.
  if (signIns.length === 0 && problem && composio.added) {
    add(
      { kind: 'composio-problem', key: 'composio', problem, needsOwner: true },
      { service: words.composioApps }
    )
  }
  for (const app of facts.tools ? botToolAppsOf(facts.tools.own, facts.tools.problems) : []) {
    add(
      {
        kind: 'app',
        key: botToolAppEntryKey(app.tool.name),
        ...app,
        needsOwner: botToolAppNeedsOwner(app)
      },
      {
        service: app.app?.name ?? botToolTitle(app.tool.name),
        hints: [botToolSubtitle(app.tool)]
      }
    )
  }
  if (imessage) {
    const needsOwner = imessage.status !== 'connected' && imessage.status !== 'paused'
    add({ kind: 'imessage', key: 'imessage', imessage, needsOwner }, { service: 'iMessage' })
  }
  const titles = botConnectorTitles(parts, words.titleSeparator)
  return entries.map((entry) => ({ ...entry, title: titles.get(entry.key)! }))
}
