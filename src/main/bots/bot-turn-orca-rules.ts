import { withBotRulesUpdate } from './bot-turn-rules-update'
import type { Held } from './bot-turn-context-types'
import type { BotTurnGiven as Given } from './bot-turn-given'
import type { StructuredAgentSessionTurnContextPlan as TurnPlan } from '../native-chat/agent-session-wire/structured-agent-session-turn-context'

export type BotTurnEntryUpdate = (
  sessionId: string,
  fields: Partial<Omit<Given, 'botId' | 'folder'>>
) => void

/** Orca's Tools and Rules, under the bot's current name, go first, where they outrank memory. */
export function botTurnOrcaRules(
  currentBotName: (botId: string) => string | null,
  update: BotTurnEntryUpdate
): (sessionId: string, entry: Given, held: Held, plan: TurnPlan | null) => TurnPlan | null {
  return (sessionId, entry, held, plan) => {
    const known = { ...entry.orcaRules, name: currentBotName(entry.botId) ?? entry.orcaRules.name }
    return withBotRulesUpdate(known, held, plan, (orcaRules) => update(sessionId, { orcaRules }))
  }
}
