/** Ambient declarations for the verbatim copy of the plugin's worktree-sweep.mjs (HOI-59 SF-3). */
export declare function selectSweepRooms(input: {
  rooms: unknown[]
  activeRooms: Set<string>
  keepPaths: string[]
  rootAllow: string
}): string[]
export declare function sweepWorktrees(input: {
  candidates: string[]
  remove: (wt: string) => Promise<void>
  log?: (m: string) => void
}): Promise<void>
