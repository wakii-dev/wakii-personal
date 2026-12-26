/** Ambient declarations for the verbatim copy of the plugin's captain-respawn.mjs (HOI-59 SF-3). */
export declare function paneMatches(pane: string, handle: string): boolean
export declare function encodeCwdProject(cwd: string): string
export declare function createCaptainRespawn(deps: unknown): {
  checkTick: (
    room: string
  ) => Promise<{
    action: string
    mode?: string
    pane?: string
    error?: string
    [k: string]: unknown
  }>
}
