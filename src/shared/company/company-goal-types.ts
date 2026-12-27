// BO-014 — Goal-to-delivery lifecycle types (plan §9.1, §9.2, §15.3)
//
// Lifecycle 8 bước (§9.1): Owner outcome → CEO clarify → PRD → feasibility →
// Captain plan → capacity → squad execute → verify → CEO report.
//
// Decision log (line 1539): rationale, source, confidence, audit trail gắn
// correlationId xuyên suốt pipeline Owner→CEO→Captain→Ticket→worker→PR→verify.
//
// Company health reports (§9.2): 6 types với metrics denominator/time-window/source/evidence.
//
// Lift deferred fields (line 1354): activeProjects, activeSquads, openRisks,
// pendingApprovals, policyVersion — data sources giờ có sẵn.

/** Goal status lifecycle (§9.1). */
export type GoalStatus =
  | 'draft'
  | 'clarifying'
  | 'planned'
  | 'executing'
  | 'verifying'
  | 'done'
  | 'cancelled'

/** Goal record full lifecycle (§9.1). */
export type GoalRecord = {
  goalId: string
  ownerOutcome: string
  clarifiedGoal: string | null
  successMeasures: string[]
  priority: number
  status: GoalStatus
  ownerBotId: string
  ceoBotId: string
  captainBotId: string | null
  projectId: string | null
  squadId: string | null
  acceptanceCriteria: string[]
  dependencies: string[]
  createdAt: number
  updatedAt: number
  completedAt: number | null
}

/** Create goal input (Owner creates draft). */
export type CreateGoalInput = {
  ownerOutcome: string
  ownerBotId: string
  ceoBotId: string
  priority: number
  successMeasures?: string[]
}

/** Clarify goal input (CEO clarifies outcome). */
export type ClarifyGoalInput = {
  goalId: string
  clarifiedGoal: string
  successMeasures: string[]
  actor: string
}

/** Plan goal input (Captain plans execution). */
export type PlanGoalInput = {
  goalId: string
  acceptanceCriteria: string[]
  dependencies: string[]
  projectId: string | null
  squadId: string | null
  captainBotId: string
  actor: string
}

/** Start execution input (Squad begins work). */
export type StartExecutionInput = {
  goalId: string
  actor: string
}

/** Verify goal input (Verification phase). */
export type VerifyGoalInput = {
  goalId: string
  evidenceRefs: string[]
  actor: string
}

/** Complete goal input (Goal done). */
export type CompleteGoalInput = {
  goalId: string
  actor: string
}

/** Cancel goal input (Goal cancelled). */
export type CancelGoalInput = {
  goalId: string
  reason: string
  actor: string
}

/** Decision log entry (line 1539). */
export type DecisionLogEntry = {
  decisionId: string
  correlationId: string
  actor: string
  action: string
  rationale: string
  source: string
  confidence: number
  beforeJson: string | null
  afterJson: string | null
  createdAt: number
}

/** Company health report types (§9.2). */
export type CompanyHealthReportType =
  | 'company'
  | 'department'
  | 'project'
  | 'quality'
  | 'workforce'
  | 'governance'

/** Company health report (§9.2). */
export type CompanyHealthReport = {
  reportId: string
  type: CompanyHealthReportType
  generatedAt: number
  metrics: Record<
    string,
    {
      value: number
      denominator: number
      timeWindow: string
      source: string
      evidenceRef: string | null
    }
  >
  narrative: string
}
