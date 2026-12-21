import type { BundledSkillOp } from '../../../shared/skills/bundled/bundled-skill-plan'

/** Interrupted siblings count as presence even when the target is absent. */
export function isPresent(op: BundledSkillOp): boolean {
  return op.observed.kind !== 'absent' || op.restoreFrom !== undefined || op.cleanup.length > 0
}
