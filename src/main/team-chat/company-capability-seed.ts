// BO-010B — seed 12 capability mặc định mapping 1-1 bảng policy §17.3 (cột
// scope/policy là việc của Policy Engine BO-011). Idempotent: insert-or-skip
// theo capability_id; CHẦN TRƯỚC DB lỗi — catch → report không crash (pattern
// backfill BO-010A). KHÔNG auto-run ở migration (migration chỉ schema; seed
// là service-layer idempotent op).
import type {
  CapabilitySeedReport,
  CapabilityResourceType,
  CapabilityRiskTier
} from '../../shared/company/company-capability-types'
import { getCapability, registerCapability } from './company-capability'

type SeedRow = {
  capabilityId: string
  action: string
  resourceType: CapabilityResourceType
  riskTier: CapabilityRiskTier
}

/** 12 hành động §17.3 — tier theo §5.2: read → R0; edit-worktree/install → R1;
 *  run-tests chạy isolated worktree (§17.3 "Allow") → R0; push/PR/merge/staging
 *  → R2; production/secrets → R3; permission grants/policy engine → R4. */
const SEED_ROWS: readonly SeedRow[] = [
  { capabilityId: 'read-repo', action: 'read-repo', resourceType: 'repo', riskTier: 'R0' },
  { capabilityId: 'edit-file', action: 'edit-file', resourceType: 'worktree', riskTier: 'R1' },
  { capabilityId: 'run-tests', action: 'run-tests', resourceType: 'worktree', riskTier: 'R0' },
  {
    capabilityId: 'install-dependency',
    action: 'install-dependency',
    resourceType: 'worktree',
    riskTier: 'R1'
  },
  { capabilityId: 'push-branch', action: 'push-branch', resourceType: 'branch', riskTier: 'R2' },
  { capabilityId: 'create-pr', action: 'create-pr', resourceType: 'repo', riskTier: 'R2' },
  { capabilityId: 'merge-pr', action: 'merge-pr', resourceType: 'branch', riskTier: 'R2' },
  {
    capabilityId: 'deploy-staging',
    action: 'deploy-staging',
    resourceType: 'environment',
    riskTier: 'R2'
  },
  {
    capabilityId: 'deploy-production',
    action: 'deploy-production',
    resourceType: 'environment',
    riskTier: 'R3'
  },
  { capabilityId: 'read-secrets', action: 'read-secrets', resourceType: 'secret', riskTier: 'R3' },
  {
    capabilityId: 'change-permission-grants',
    action: 'change-permission-grants',
    resourceType: 'policy',
    riskTier: 'R4'
  },
  {
    capabilityId: 'modify-policy-engine',
    action: 'modify-policy-engine',
    resourceType: 'policy',
    riskTier: 'R4'
  }
]

/** Inject seam (pattern company-skill-migration Deps): test thay {get,
 *  register} để simulate service layer nổ mà không vi.mock module. */
type SeedDeps = {
  get: (capabilityId: string) => ReturnType<typeof getCapability>
  register: (
    input: Parameters<typeof registerCapability>[0]
  ) => ReturnType<typeof registerCapability>
}

const DEFAULT_DEPS: SeedDeps = { get: getCapability, register: registerCapability }

/** Seed actor 'system' (registry bootstrap, không phải mutation của user). */
const SEED_ACTOR = 'system'

/** Seed 12 capability idempotent. Mỗi row: get → có rồi skip; chưa có →
 *  register (audit grant actor system). Lỗi từng row → push vào failures,
 *  KHÔNG crash. */
export function seedDefaults(deps: Partial<SeedDeps> = {}): CapabilitySeedReport {
  const d: SeedDeps = { ...DEFAULT_DEPS, ...deps }
  const report: CapabilitySeedReport = { seeded: 0, skippedExisting: 0, failures: [] }
  for (const row of SEED_ROWS) {
    try {
      if (d.get(row.capabilityId) !== null) {
        report.skippedExisting += 1
        continue
      }
      d.register({
        capabilityId: row.capabilityId,
        action: row.action,
        resourceType: row.resourceType,
        riskTier: row.riskTier,
        actor: SEED_ACTOR
      })
      report.seeded += 1
    } catch (e) {
      report.failures.push({
        capabilityId: row.capabilityId,
        reason: String((e as { message?: unknown })?.message ?? e)
      })
    }
  }
  return report
}
