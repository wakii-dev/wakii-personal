import * as z from 'zod'

/** The account a link was made under; absent on links made before owners were recorded. */
export const BotLinkOwner = { ownerUserId: z.string().min(1).optional() }

/** The Jira site the bot takes requests in, through the owner's sign-in on this computer. */
export const BotJiraSchema = z.object({
  siteId: z.string().min(1),
  siteUrl: z.string().min(1),
  siteName: z.string().optional(),
  accountId: z.string().optional()
})

/** The GitLab server the bot takes requests on, through the owner's personal access token on its host. */
export const BotGitLabSchema = z.object({
  baseUrl: z.string().url(),
  userId: z.number().int().nonnegative(),
  username: z.string().min(1),
  name: z.string().optional()
})

export const BotGitLabLinkSchema = BotGitLabSchema.extend(BotLinkOwner)
export const BotJiraLinkSchema = BotJiraSchema.extend(BotLinkOwner)

export type BotGitLabLink = z.infer<typeof BotGitLabLinkSchema>
export type BotJiraLink = z.infer<typeof BotJiraLinkSchema>
