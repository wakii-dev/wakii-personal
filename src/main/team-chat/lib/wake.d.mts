/** Ambient declarations for the verbatim copy of the plugin's wake.mjs (HOI-59 SF-3). */
export declare function floatingCaptainBrief(room: string, opts?: { autonomy?: boolean }): string
export declare function wakeRoomCaptain(
  room: string,
  deps?: unknown
): Promise<{ wt?: string; floating?: boolean; terminalId?: string; error?: string } | null>
export declare const WAKE_INJECT_TEXT: string
export declare function deliverWakeInject(opts: {
  room: string
  pane: string
  inject?: unknown
  sleep?: unknown
  retryDelayMs?: number
  log?: unknown
  announce?: unknown
  text?: string
}): Promise<boolean>
export declare function captainSpawnEnv(base?: NodeJS.ProcessEnv): NodeJS.ProcessEnv
export declare function createWake(
  orca: unknown,
  deps?: unknown
): {
  wakeCaptainFor: (
    room: string
  ) => Promise<{ wt?: string; floating?: boolean; terminalId?: string; error?: string } | null>
  wakingRooms: Map<string, number>
}
