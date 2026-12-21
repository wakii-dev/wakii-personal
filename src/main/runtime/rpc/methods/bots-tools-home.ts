import { InvalidArgumentError } from '../core'
import type { BotToolsFolder, BotToolsHome } from '../../../bots/bot-tools-host'
import { botToolsSupported } from '../../../../shared/bot-tools'
import type { Bot } from '../../../../shared/bot-types'
import { requireLegacyAgentSessionAccountHome } from '../../../../shared/agent-session/lifecycle/accounts/agent-session-account-home'
import { claudeConfigDirEnvPatch } from '../../../claude/structured/launch/claude-config-dir-pin'
import { structuredAgentHostLaunchSources } from '../../agent-session/launch/structured-agent-launch-support'
import { structuredAgentRuntimeMetadata } from '../../agent-session/installation/structured-agent-runtime-metadata'
import type { OrcaRuntimeService } from '../../orca-runtime'

/** The tools home an agent's CLI runs with on this host, resolved without a bot record: the MCP
 *  host list checks the relay owner's folder the same way a bot's chats do. */
export async function toolsHomeFor(
  runtime: OrcaRuntimeService,
  agent: Bot['agent'],
  folder: BotToolsFolder
): Promise<BotToolsHome> {
  if (!botToolsSupported(agent)) {
    return { ...folder, agent }
  }
  const release = new AbortController()
  try {
    const sources = await structuredAgentHostLaunchSources(agent, runtime, release.signal)
    const program = structuredAgentRuntimeMetadata(agent)?.chatProgram
    if (!program) {
      // A CLI agent without a chat program has no tools home to check servers against.
      throw new InvalidArgumentError(`${agent} isn't available on this computer.`)
    }
    const { command, prefixArgs, env } = await Promise.resolve(
      program.resolve(sources.env, sources.commandSettings)
    )
    const home = requireLegacyAgentSessionAccountHome(sources.accountHome).path
    // As a chat's launch pins it: only a non-default home; the CLI then reads the config dir its env names.
    const cliEnv = agent === 'claude' ? { ...env, ...claudeConfigDirEnvPatch(home, { env }) } : env
    return {
      ...folder,
      agent,
      command,
      prefixArgs: [...prefixArgs],
      env: cliEnv,
      accountHome: agent === 'claude' ? cliEnv.CLAUDE_CONFIG_DIR?.trim() || null : home
    }
  } finally {
    release.abort()
  }
}
