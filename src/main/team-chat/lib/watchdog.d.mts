/** Ambient declarations for the verbatim copy of the plugin's watchdog.mjs (HOI-59 SF-3). */
export declare function mergeOrchestrationWorkers(dbWorkers: any[], orchWorkers: any[]): any[]
export declare function createWatchdog(deps: any): {
  checkTick: (room: string) => Promise<{ warned?: number; acted?: number; [k: string]: any }>
}
