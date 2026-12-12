// R2.1a — wire contract recipe run card (chat UI weaver ↔ main smith). Nguồn dữ
// liệu: bảng recipe_runs / recipe_step_runs / gates / rooms trong team-chat.db
// (runner CLI là nguồn sự thật, Quyết định 7 spec R2.1). Journal chỉ neo card
// (AgentJournalWorkflowRunItem); renderer fetch per-run qua RPC, không poll toàn
// bộ runs (mẫu zero-leak getRoomStatus).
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
