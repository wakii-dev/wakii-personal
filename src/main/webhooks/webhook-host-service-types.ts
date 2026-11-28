import type {
  AutomationEventTrigger,
  AutomationRunEvent
} from '../../shared/automation-event-triggers'
import type { Automation } from '../../shared/automations/automation-definition'
import type { AutomationRun } from '../../shared/automations/history/automation-run'
import type { Bot } from '../../shared/bot-types'
import type { ConnectorCloud } from '../connector-cloud/connector-cloud'
import type { EventStartGate } from '../automations/automation-trigger-runs'
import type { WebhookCloudCalls } from './webhook-cloud-routes'
import type { WebhookHostService } from './webhook-host-service'

/** What the automation controller asks of webhooks when it saves an automation. */
export type AutomationWebhooks = Pick<
  WebhookHostService,
  'advertised' | 'signedOut' | 'settle' | 'saved' | 'abandoned'
>

export type WebhookHostServiceDeps = {
  userDataPath: string
  account: () => string | null
  cloud: () =>
    | (Pick<ConnectorCloud, 'call' | 'cloudFeatures' | 'withConnection'> &
        Partial<Pick<ConnectorCloud, 'status'>>)
    | null
  automations: {
    list: () => readonly Automation[]
    runs: (automationId: string) => readonly AutomationRun[]
    setTriggers: (id: string, on: AutomationEventTrigger[]) => void
    remove: (id: string) => void
  }
  botFolder: (botId: string) => string | null
  /** Every bot's folder on this host, for the call-file sweep. */
  botFolders: () => readonly string[]
  botExists: (botId: string) => boolean
  /** Bots from a newer app build, whose webhooks an older build must not run. */
  newerAgentBotIds?: () => ReadonlySet<string>
  bot: (botId: string) => Bot | undefined
  /** The bot's "couldn't finish" notification, on this computer and paired phones; never an agent turn. */
  notifyOwner: (
    bot: Bot,
    automation: Pick<Automation, 'name'>,
    notice: { title: string; body: string }
  ) => void
  runForEvent: (
    automationId: string,
    event: AutomationRunEvent,
    gate: EventStartGate
  ) => Promise<AutomationRun | null>
  /** For tests: the routes, instead of the connector's. */
  routes?: WebhookCloudCalls
}
