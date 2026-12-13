import { homedir } from 'node:os'
import { join } from 'node:path'
import { runProcess } from '@orca/process-host'
import { defineMethod } from '../../core'
import {
  RecipeGateApproveParams,
  RecipeRunViewParams
} from '../../../../../shared/rpc-contract/recipes/recipe-params'
import { readRecipeRunCardView } from '../../../../recipes-runner/recipe-run-card-view'
import { resolveTeamChatDbPath } from '../../../../recipes-runner/recipe-run-db-path'

// R2.1a — RPC recipe cho card workflow trong chat UI: runView đọc per-run
// (zero-leak), approveGate là owner action (click của owner ≡ cờ --owner của
// fence team-orch; bot vẫn bị chặn phía bin). DB path theo chain team-orch.

export const RECIPES_METHODS = [
  defineMethod({
    name: 'recipes.runView',
    permission: 'workspace',
<<<<<<< HEAD
=======
    share: 'not-shared',
>>>>>>> features/embedded-recipe-r0
    params: RecipeRunViewParams,
    handler: (params) => {
      const run = readRecipeRunCardView(resolveTeamChatDbPath(), { runId: params.runId })
      return run ? { ok: true, run } : { ok: false, reason: 'run_not_found' }
    }
  }),
  defineMethod({
    name: 'recipes.approveGate',
    permission: 'workspace',
<<<<<<< HEAD
=======
    share: 'not-shared',
>>>>>>> features/embedded-recipe-r0
    params: RecipeGateApproveParams,
    handler: async (params) => {
      const run = readRecipeRunCardView(resolveTeamChatDbPath(), { runId: params.runId })
      if (!run) {
        return { ok: false, reason: 'run_not_found' }
      }
      if (!run.gate) {
        return { ok: false, reason: 'no_pending_gate' }
      }
      if (!run.worktree) {
        return { ok: false, reason: 'room_worktree_missing' }
      }
      const teamOrch = join(homedir(), '.claude', 'bin', 'team-orch')
      const result = await runProcess({
        program: teamOrch,
        args: ['gate-resolve', '--plan', '--owner', '--worktree', run.worktree],
        timeoutMs: 120_000
      })
      if (result.code !== 0) {
        return {
          ok: false,
          reason: `gate_resolve_exit_${result.code}: ${(result.stderr || result.stdout).slice(0, 300)}`
        }
      }
      return { ok: true }
    }
  })
]
