import type { AutomationService } from '../../automations/automation-service'
import { createRuntimeAutomationService } from '../../automations/runtime-automation-service'
import { mainProcessState as state } from '../main-process-state'

export function initializeMainProcessAutomations(): AutomationService {
  const store = state.store
  const runtime = state.core.runtime
  const claudeUsage = state.core.claudeUsage
  const codexUsage = state.core.codexUsage
  if (!store || !runtime || !claudeUsage || !codexUsage) {
    throw new Error('Runtime and usage stores must be initialized before automations')
  }
  const service = createRuntimeAutomationService({
    store,
    runtime,
    claudeUsage,
    codexUsage,
    // Remote clients mirror schedules; only server processes execute remote_host_service ownership.
    allowRemoteHostScheduling: state.isServeMode
  })
  state.core.automations = service
  return service
}
