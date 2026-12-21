import * as ExecutionHost from '../../../../../shared/execution-host/execution-host'
import { isTuiAgent } from '../../../../../shared/agent-launch/catalog/tui-agent-config'
import { nativeChatPreferenceFor } from '../../../../../shared/agent-launch/choices/structured-native-chat-launch-route'
import { readHostStructuredAgents } from '@/runtime/native-chat/agent-catalogs/host-structured-agents'
import type { readAgentMenuLaunchFacts } from './agent-menu-launch-facts'
import type { AppState } from '@/store/types'
import type { TuiAgent } from '../../../../../shared/agent-launch/catalog/tui-agent'

/** Agents worth a menu row: the union of known chat agents with the host and local structured
 *  catalogs, filtered to agents whose launch preference is on. */
export function readAgentMenuChatAgents({
  local,
  roster,
  settings,
  facts,
  state
}: {
  local: boolean
  roster: readonly string[] | undefined
  settings: Partial<AppState['settings']> | AppState['settings'] | null
  facts: ReturnType<typeof readAgentMenuLaunchFacts>
  state: AppState
}): TuiAgent[] {
  const localCatalog =
    local && roster
      ? roster
      : readHostStructuredAgents(
          ExecutionHost.LOCAL_EXECUTION_HOST_ID,
          state.runtimeStatusByEnvironmentId
        )?.map(({ agent }) => agent)
  const hostCatalog =
    roster ??
    readHostStructuredAgents(facts.executionHostId, state.runtimeStatusByEnvironmentId)?.map(
      ({ agent }) => agent
    )
  return [
    ...new Set([
      'claude',
      'codex',
      ...(localCatalog ?? []),
      ...(hostCatalog ?? []),
      ...Object.keys(settings?.nativeChatProviders ?? {})
        .filter(isTuiAgent)
        .filter((agent) => nativeChatPreferenceFor(settings, agent))
    ])
  ].filter(isTuiAgent)
}
