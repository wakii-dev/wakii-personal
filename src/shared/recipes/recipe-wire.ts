// Phase B P1 — wire contract recipe (UI side weaver ↔ engine smith). Nguồn dữ liệu:
// schema recipe YAML rules/team-ops/recipes/*.workflow.yaml (schema thật Phase A) +
// spec impact-analyst item16 (R2 plan-preview, R3 run state, B-2 IPC).
// Zero-leak: mọi read trả per-run/per-recipe, KHÔNG trả toàn bộ runs (mẫu
// getRoomStatus). Mutation qua fence engine-side. Renderer không poll — push
// ping broadcast + fetch per-run.

/** Trạng thái run/step — đồng bộ với bảng recipe_runs engine (R3). */
export type RecipeLifecycleStatus = 'planning' | 'running' | 'blocked' | 'done' | 'failed'

/** 1 node cây plan-preview (R2): agent vai, thứ tự, nhánh repeat + điều kiện dừng. */
export type RecipePreviewStep = {
  stepId: string
  type: 'step' | 'repeat'
  /** Agent vai hoặc template `'{{x.agent}}'` — hiển thị nguyên văn trong preview. */
  agent: string
  description: string
  input?: string | null
  outputs?: readonly string[]
  /** Chỉ node repeat: cap vòng (đã validate ≤5 engine-side). */
  maxIterations?: number
  onMaxIterations?: string
  exitCondition?: { containsText?: string } | null
  /** Con của node repeat; depth đã validate ≤4 engine-side. */
  steps?: readonly RecipePreviewStep[]
}

export type RecipePreview = {
  recipeId: string
  name: string
  description: string
  steps: readonly RecipePreviewStep[]
}

export type RecipePreviewResult = {
  ok: boolean
  reason?: string
  preview?: RecipePreview
}

/** 1 step của run đang chạy (R3). */
export type RecipeStepRun = {
  stepId: string
  iteration: number
  status: RecipeLifecycleStatus
  dispatchId?: string | null
  startedAt?: number | null
  endedAt?: number | null
}

export type RecipeRunStatus = {
  runId: string
  recipeId: string
  status: RecipeLifecycleStatus
  steps: readonly RecipeStepRun[]
}

export type RecipeRunStatusResult = {
  ok: boolean
  reason?: string
  run?: RecipeRunStatus
}

export type RecipeRunResult = {
  ok: boolean
  reason?: string
  runId?: string
}
