// Fork: the coordinator run record lives here (kept under the line budget).

export type CoordinatorStatus = 'idle' | 'running' | 'completed' | 'failed'

export type CoordinatorRun = {
  id: string
  spec: string
  status: CoordinatorStatus
  coordinator_handle: string
  poll_interval_ms: number
  created_at: string
  completed_at: string | null
  scheduler_lost_at: string | null
}
