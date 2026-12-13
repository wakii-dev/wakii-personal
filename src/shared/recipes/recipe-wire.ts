// R2.1a — wire contract recipe run card (chat UI weaver ↔ main smith). Nguồn dữ
// liệu: bảng recipe_runs / recipe_step_runs / gates / rooms trong team-chat.db
// (runner CLI là nguồn sự thật, Quyết định 7 spec R2.1). Journal chỉ neo card
// (AgentJournalWorkflowRunItem); renderer fetch per-run qua RPC, không poll toàn
// bộ runs (mẫu zero-leak getRoomStatus).
<<<<<<< HEAD
// Merge (2.3.36): phần dưới thêm wire types RecipePanel (nhánh wakii-dev) —
// additive, không đổi contract card ở trên.
export type RecipeLifecycleStatus = 'planning' | 'running' | 'blocked' | 'done' | 'failed'

/** Trạng thái 1 bước trong card: settled lấy từ bảng, còn lại suy từ thứ tự manifest. */
export type RecipeCardStepStatus = 'pending' | 'running' | 'done' | 'failed' | 'awaiting'

export type RecipeCardStep = {
  stepId: string
  /** 'step' | 'human_gate' | nhóm điều khiển (sequence/parallel/repeat/watch). */
  type: 'step' | 'gate' | 'group'
  /** Vai agent (agentRef) hoặc 'owner' với gate; nhóm lấy loại làm nhãn. */
  agent: string
  /** Vòng lặp thứ mấy (repeat); 1 là không lặp. */
  iteration: number
  status: RecipeCardStepStatus
  /** Đoạn output đã settle (đã cắt ngắn), chỉ để hiển thị. */
  output?: string | null
}

/** Gate owner đang giữ: null khi run không chờ duyệt. */
export type RecipeCardGate = {
  id: string
  stepId: string | null
  prompt: string | null
}

/** 1 run đọc per-run cho card trong chat UI. */
export type RecipeRunCardView = {
  runId: string
  recipeId: string
  recipeName: string
  room: string
  /** Worktree của room (từ bảng rooms), cho hành động duyệt gate. */
  worktree: string | null
  task: string | null
  status: RecipeLifecycleStatus
  reason: string | null
  startedAt: number
  finishedAt: number | null
  steps: readonly RecipeCardStep[]
  gate: RecipeCardGate | null
}

export type RecipeRunViewResult = {
  ok: boolean
  reason?: string
  run?: RecipeRunCardView
}

export type RecipeGateApproveResult = {
  ok: boolean
  reason?: string
}

// ——— RecipePanel wire (wakii-dev) — plan-preview + run progress qua IPC ———
export type RecipePreviewStep = {
  stepId: string
  type: 'step' | 'repeat'
  agent: string
  description?: string
  input?: string
  outputs?: string[]
  maxIterations?: number
  onMaxIterations?: string
  exitCondition?: { containsText?: string } | null
  steps?: RecipePreviewStep[]
}

export type RecipePreview = {
  recipeId: string
  name: string
  description?: string
  requiredInputs?: { name: string; description?: string }[]
  steps: RecipePreviewStep[]
}

export type RecipePreviewResult = {
  ok: boolean
  reason?: string
  preview?: RecipePreview
}

export type RecipeStepRun = {
  stepId: string
  iteration: number
  status: RecipeLifecycleStatus
  dispatchId?: string
  startedAt?: number
  endedAt?: number
=======
export type RecipeLifecycleStatus = 'running' | 'blocked' | 'done' | 'failed'

/** Trạng thái 1 bước trong card: settled lấy từ bảng, còn lại suy từ thứ tự manifest. */
export type RecipeCardStepStatus = 'pending' | 'running' | 'done' | 'failed' | 'awaiting'

export type RecipeCardStep = {
  stepId: string
  /** 'step' | 'human_gate' | nhóm điều khiển (sequence/parallel/repeat/watch). */
  type: 'step' | 'gate' | 'group'
  /** Vai agent (agentRef) hoặc 'owner' với gate; nhóm lấy loại làm nhãn. */
  agent: string
  /** Vòng lặp thứ mấy (repeat); 1 là không lặp. */
  iteration: number
  status: RecipeCardStepStatus
  /** Đoạn output đã settle (đã cắt ngắn), chỉ để hiển thị. */
  output?: string | null
>>>>>>> features/embedded-recipe-r0
}

/** Gate owner đang giữ: null khi run không chờ duyệt. */
export type RecipeCardGate = {
  id: string
  stepId: string | null
  prompt: string | null
}

/** 1 run đọc per-run cho card trong chat UI. */
export type RecipeRunCardView = {
  runId: string
  recipeId: string
  recipeName: string
  room: string
  /** Worktree của room (từ bảng rooms), cho hành động duyệt gate. */
  worktree: string | null
  task: string | null
  status: RecipeLifecycleStatus
<<<<<<< HEAD
  steps: RecipeStepRun[]
=======
  reason: string | null
  startedAt: number
  finishedAt: number | null
  steps: readonly RecipeCardStep[]
  gate: RecipeCardGate | null
>>>>>>> features/embedded-recipe-r0
}

export type RecipeRunViewResult = {
  ok: boolean
  reason?: string
  run?: RecipeRunCardView
}

export type RecipeGateApproveResult = {
  ok: boolean
  reason?: string
}
