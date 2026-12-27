// BO-014 — health reports (plan §9.2) READ-ONLY — không audit, 1 snapshot
// nhất quán trong 1 read transaction. Metrics có nguồn thật
// (company_goals/company_squads/company_approvals) hoặc placeholder 0 ghi rõ
// nguồn thiếu (BO-013/BO-015 chưa ship data). Helpers chung ở
// lib/company-goal-shared.ts.
import { createNonSecureContextUuid } from '../../shared/identifiers/non-secure-context-uuid'
import { withTeamDbVal } from './lib/team-db.mjs'
import { parseStringArray } from './lib/company-goal-shared'
import type { TeamDb } from './team-chat-worker-autonomy-shared'
import type {
  CompanyHealthReport,
  CompanyHealthReportType,
  GoalStatus
} from '../../shared/company/company-goal-types'

const REPORT_TYPES: CompanyHealthReportType[] = [
  'company',
  'department',
  'project',
  'quality',
  'workforce',
  'governance'
]

type Metric = CompanyHealthReport['metrics'][string]

function placeholder(label: string): Metric {
  return {
    value: 0,
    denominator: 0,
    timeWindow: 'all-time',
    source: `placeholder (BO-013/BO-015 chưa ship: ${label})`,
    evidenceRef: null
  }
}

/** Health report (§9.2) READ-ONLY — 1 snapshot nhất quán trong 1 read
 *  transaction. Metrics nguồn thật: company_goals/company_squads/
 *  company_approvals; còn lại placeholder 0 ghi rõ nguồn thiếu. */
export function generateCompanyHealthReport(type: CompanyHealthReportType): CompanyHealthReport {
  if (!REPORT_TYPES.includes(type)) {
    throw new Error(`goals: report type '${type}' không hợp lệ (chỉ ${REPORT_TYPES.join('|')})`)
  }
  const reportId = createNonSecureContextUuid()
  const generatedAt = Date.now()
  const metrics: CompanyHealthReport['metrics'] = withTeamDbVal(
    (db: TeamDb) => {
      const goalRows = db
        .prepare('SELECT status, COUNT(*) AS n FROM company_goals GROUP BY status')
        .all() as { status: unknown; n: unknown }[]
      const byStatus = new Map<string, number>(goalRows.map((r) => [String(r.status), Number(r.n)]))
      const count = (s: GoalStatus): number => byStatus.get(s) ?? 0
      const totalGoals = [...byStatus.values()].reduce((a, b) => a + b, 0)
      const done = count('done')
      const squadRow = db
        .prepare(
          "SELECT COUNT(*) AS n, COUNT(DISTINCT project_id) AS p FROM company_squads WHERE status = 'active'"
        )
        .get() as { n: unknown; p: unknown }
      const approvalRows = db
        .prepare('SELECT decision, COUNT(*) AS n FROM company_approvals GROUP BY decision')
        .all() as { decision: unknown; n: unknown }[]
      const byDecision = new Map<string, number>(
        approvalRows.map((r) => [String(r.decision), Number(r.n)])
      )

      const m: CompanyHealthReport['metrics'] = {}
      if (type === 'company') {
        m.activeProjects = {
          value: Number(squadRow.p),
          denominator: Number(squadRow.p),
          timeWindow: 'all-time',
          source: 'company_squads (active)',
          evidenceRef: null
        }
        m.deliveryConfidence = {
          value: done,
          denominator: Math.max(totalGoals - count('cancelled'), 0),
          timeWindow: 'all-time',
          source: 'company_goals (done / không-cancelled)',
          evidenceRef: null
        }
        m.blockedOutcomes = {
          value: count('draft') + count('clarifying'),
          denominator: totalGoals,
          timeWindow: 'all-time',
          source: 'company_goals (draft+clarifying)',
          evidenceRef: null
        }
        // BO-015: criticalRisks thật — critical 'open' / tổng risks 'open' (company_risks).
        const riskRow = db
          .prepare(
            "SELECT COUNT(*) AS n, SUM(CASE WHEN severity = 'critical' THEN 1 ELSE 0 END) AS c FROM company_risks WHERE status = 'open'"
          )
          .get() as { n: unknown; c: unknown }
        m.criticalRisks = {
          value: Number(riskRow?.c ?? 0),
          denominator: Number(riskRow?.n ?? 0),
          timeWindow: 'all-time',
          source: 'risk',
          evidenceRef: null
        }
      } else if (type === 'department') {
        m.capacity = placeholder('allocator capacity (BO-013)')
        m.workload = placeholder('allocator workload (BO-013)')
        m.unresolvedBlockers = placeholder('blocker registry (BO-015)')
        m.skillGaps = placeholder('skill matrix (BO-015)')
      } else if (type === 'project') {
        const inFlight = count('planned') + count('executing') + count('verifying')
        const depRows = db.prepare('SELECT dependencies_json FROM company_goals').all() as {
          dependencies_json: unknown
        }[]
        const depEdges = depRows.reduce(
          (acc, r) => acc + parseStringArray(r.dependencies_json).length,
          0
        )
        m.milestones = {
          value: inFlight,
          denominator: totalGoals,
          timeWindow: 'all-time',
          source: 'company_goals (planned+executing+verifying)',
          evidenceRef: null
        }
        m.scope = {
          value: totalGoals,
          denominator: totalGoals,
          timeWindow: 'all-time',
          source: 'company_goals (tổng goal)',
          evidenceRef: null
        }
        m.dependencies = {
          value: depEdges,
          denominator: depEdges,
          timeWindow: 'all-time',
          source: 'company_goals (dependencies_json)',
          evidenceRef: null
        }
        // BO-015: risks thật — report API chưa nhận projectId → đếm risks 'open'
        // có gắn project (linked_project_id IS NOT NULL).
        const projectRiskRow = db
          .prepare(
            "SELECT COUNT(*) AS n FROM company_risks WHERE status = 'open' AND linked_project_id IS NOT NULL"
          )
          .get() as { n: unknown }
        m.risks = {
          value: Number(projectRiskRow?.n ?? 0),
          denominator: Number(projectRiskRow?.n ?? 0),
          timeWindow: 'all-time',
          source: 'risk',
          evidenceRef: null
        }
        m.deliverableAcceptance = {
          value: done,
          denominator: totalGoals,
          timeWindow: 'all-time',
          source: 'company_goals (done / tổng)',
          evidenceRef: null
        }
      } else if (type === 'quality') {
        m.defectEscape = placeholder('defect tracking (BO-015)')
        m.regression = placeholder('regression tracking (BO-015)')
        m.verificationPassRate = {
          value: done,
          denominator: done + count('verifying'),
          timeWindow: 'all-time',
          source: 'company_goals (done / đã vào verifying)',
          evidenceRef: null
        }
        m.unresolvedSeverity = placeholder('severity tracking (BO-015)')
      } else if (type === 'workforce') {
        m.availability = placeholder('BO-015')
        m.concurrency = placeholder('BO-015')
        m.assignmentConflicts = placeholder('BO-015')
        m.reliability = placeholder('BO-015')
      } else {
        m.pendingApprovals = {
          value: byDecision.get('pending') ?? 0,
          denominator: [...byDecision.values()].reduce((a, b) => a + b, 0),
          timeWindow: 'all-time',
          source: 'company_approvals (decision=pending)',
          evidenceRef: null
        }
        m.deniedActions = {
          value: byDecision.get('denied') ?? 0,
          denominator: [...byDecision.values()].reduce((a, b) => a + b, 0),
          timeWindow: 'all-time',
          source: 'company_approvals (decision=denied)',
          evidenceRef: null
        }
        m.exceptions = placeholder('exception registry (BO-015)')
        m.policyViolations = placeholder('policy violation feed (BO-015)')
      }
      return m
    },
    {} as CompanyHealthReport['metrics']
  )
  if (!metrics || Object.keys(metrics).length === 0) {
    throw new Error(
      'goals: generateCompanyHealthReport FAIL — team-chat DB không mở được (thấy log [team-db])'
    )
  }
  return {
    reportId,
    type,
    generatedAt,
    metrics,
    narrative: `Company health report '${type}' — ${Object.keys(metrics).join(', ')} (generated ${new Date(generatedAt).toISOString()})`
  }
}
