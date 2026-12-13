import { botWorkHasPrBranch } from '../bots/bot-work-pr-branch'
import { botHomeWorktreeOnBranch, workerGitHubRepo } from '../bots/bot-work-pr-home-branch'
import type { BotWorkRecord } from '../bots/bot-work-record'
import type { BotHomeLineage } from '../bots/bot-work-pr-home-branch'
import type { BotWorkRuntime } from '../bots/bot-work-runtime'
import type { OwnPullRequest } from '../connector-cloud/own-pr-trigger-guard'
import type { Bot } from '../../shared/bot-types'

/** Whether a bot's work on this host opened this pull request as its owner: a live worker's, or a
 *  workspace under a bot's home with its head branch checked out. */
export async function botWorkPullRequestOf(
  botWork: Pick<BotWorkRecord, 'store' | 'check'>,
  listBots: () => readonly Bot[],
  botWorkRuntime: BotWorkRuntime & BotHomeLineage,
  pr: OwnPullRequest
): Promise<boolean> {
  const liveRows = await botWork.store().liveRows()
  return (
    (await botWorkHasPrBranch(
      {
        rows: () => liveRows.filter((row) => listBots().some((bot) => bot.id === row.botId)),
        workspace: async (row) => {
          const checked = await botWork.check(row)
          const worker = checked?.worker
          const branch = checked?.workspace?.branch
          return worker && branch
            ? { branch, githubRepo: () => workerGitHubRepo(botWorkRuntime, worker, branch) }
            : null
        }
      },
      pr
    )) || (await botHomeWorktreeOnBranch(botWorkRuntime, pr.head, pr.headRef))
  )
}
