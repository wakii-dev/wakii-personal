/** Ambient declarations for the verbatim copy of the plugin's watchdog.mjs (HOI-59 SF-3). */
export declare function mergeOrchestrationWorkers(
  dbWorkers: unknown[],
  orchWorkers: unknown[]
): unknown[]
export declare function createWatchdog(deps: unknown): {
  checkTick: (room: string) => Promise<{ warned?: number; acted?: number; [k: string]: unknown }>
}
