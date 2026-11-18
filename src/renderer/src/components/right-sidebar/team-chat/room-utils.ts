// HOI-59 SF-2 — shared types + room/worktree helpers cho team-chat panel
// (move verbatim từ TeamChatPanel.tsx khi tách file ≤400 dòng — không đổi behavior).

export type TeamChatMessage = {
  at: number
  from: string
  role?: string
  channel?: string
  text: string
}

export type TeamChatRoom = {
  id: string
  status: string
  feature: string | null
  run: string | null
  meta: Record<string, unknown> | null
  msgs: number
  lastAt: number
}

export type TeamChatProjects = {
  current?: string
  currentPath?: string
  root?: string
  items?: { name: string; path: string }[]
}

/** Tên hiển thị VIẾT HOA CHỮ CÁI ĐẦU mỗi từ (weaver → Weaver) — display-only, không đổi data. */
export function displayNameOf(name: string): string {
  return String(name || '').replace(/\b\w/g, (c) => c.toUpperCase())
}

/** Last path segment of a `repo::/path/to/name` worktree key, else the key itself. */
export function worktreeName(activeWorktreeId: string | null): string | null {
  if (!activeWorktreeId) {
    return null
  }
  const path = activeWorktreeId.includes('::') ? activeWorktreeId.split('::')[1] : activeWorktreeId
  const segments = path.split('/').filter(Boolean)
  return segments.length ? (segments.at(-1) ?? null) : null
}

// HOI-59 SF-2 — worktree auto-follow, port từ plugin panel.html:1218-1247.
/** Normalize a worktree path for comparison: \→/, trailing / off, lowercase. */
export function normWtPath(p: unknown): string {
  return String(p || '')
    .replace(/\\/g, '/')
    .replace(/\/+$/, '')
    .toLowerCase()
}

/** Room whose meta.worktree matches the focused worktree path, else null. */
export function matchWorktreeRoom(
  rooms: TeamChatRoom[],
  wtPath: string | null
): TeamChatRoom | null {
  const want = normWtPath(wtPath)
  if (!want) {
    return null
  }
  return rooms.find((r) => normWtPath(r.meta?.worktree) === want) ?? null
}

/** Room lane shows only the focused worktree's rooms + general (CEO 10/11 — no fallback). */
export function filterRoomsForWorktree(
  rooms: TeamChatRoom[],
  wtPath: string | null
): TeamChatRoom[] {
  const want = normWtPath(wtPath)
  if (!want) {
    return rooms
  }
  return rooms.filter((r) => r.id === 'general' || normWtPath(r.meta?.worktree) === want)
}

/** Leaf name of a worktree path → sanitized room id (plugin nrRepo prefill parity). */
export function wtPathLeaf(p: string | null | undefined): string {
  const seg = String(p || '')
    .replace(/\\/g, '/')
    .split('/')
    .filter(Boolean)
  const leaf = seg.length ? (seg.at(-1) ?? '') : ''
  return leaf
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

/** Room channel for a message: absent channel belongs to general (plugin parity). */
export function channelOf(message: TeamChatMessage): string {
  return message.channel || 'general'
}

export function sameMessage(a: TeamChatMessage, b: TeamChatMessage): boolean {
  return a.from === b.from && a.text === b.text && channelOf(a) === channelOf(b)
}
