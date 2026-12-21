import * as z from 'zod'

/** The bot's own Slack app, once created; its install state is read from the cloud. */
export const BotSlackAppSchema = z.object({ appId: z.string().min(1), teamId: z.string().min(1) })

/** The Linear workspace the bot takes requests in, through Orca's one shared Linear app. */
export const BotLinearSchema = z.object({
  workspaceId: z.string().min(1),
  workspaceName: z.string(),
  /** linear.app/<urlKey>, which tells apart workspaces that share a name. */
  urlKey: z.string().optional()
})

/** The Jira site the bot takes requests in, through the owner's sign-in on this computer. */
export const BotJiraSchema = z.object({
  /** The signed-in site's id, as the Jira site store keys it. */
  siteId: z.string().min(1),
  /** The site's URL as it was signed in: company.atlassian.net, or a self-hosted base URL. */
  siteUrl: z.string().min(1),
  siteName: z.string().optional(),
  accountId: z.string().optional()
})

/** The bot answers on GitHub, in every installation of Orca's one shared GitHub app the owner's link can see but the removed ones. */
export const BotGitHubSchema = z.object({
  removedInstallationIds: z.array(z.string().min(1)).max(100).optional()
})

/** The account a link was made under; absent on links made before owners were recorded. */
export const BotLinkOwner = { ownerUserId: z.string().min(1).optional() }

/** Workspaces one connector can hold for a bot. */
export const BOT_MAX_CONNECTOR_WORKSPACES = 8
export const BOT_MAX_SKILL_PROJECTS = 20
export const BotSlackLinkSchema = BotSlackAppSchema.extend(BotLinkOwner)
export const BotLinearLinkSchema = BotLinearSchema.extend(BotLinkOwner)
/** The GitLab server the bot takes requests on, through the owner's personal access token on its host. */
export const BotGitLabSchema = z.object({
  /** The server's root URL, no trailing slash. */
  baseUrl: z.string().url(),
  userId: z.number().int().nonnegative(),
  username: z.string().min(1),
  name: z.string().optional()
})

export const BotGitLabLinkSchema = BotGitLabSchema.extend(BotLinkOwner)
export const BotJiraLinkSchema = BotJiraSchema.extend(BotLinkOwner)

export type BotGitLabLink = z.infer<typeof BotGitLabLinkSchema>
export type BotJiraLink = z.infer<typeof BotJiraLinkSchema>
