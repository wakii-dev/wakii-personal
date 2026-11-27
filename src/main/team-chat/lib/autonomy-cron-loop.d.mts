/** Ambient declarations for the verbatim copy of the plugin's autonomy-cron-loop.mjs (HOI-59 SF-3). */
export declare function shouldBumpRespawn(msg: { channel?: string; role?: string } | null): boolean
export declare function resolveClaudeBin(): string
export declare function buildCronSpawnCommand(bin: string, args: string[]): { cmd: string; args: string[] }
export declare function clearInFlightIfOwner(read: (room: string) => Promise<{ at: number } | null>, clear: (room: string) => Promise<void>, room: string, at: number): Promise<void>
export declare function createAutonomyCronLoop(deps: any): {
  cronTick: (room: string, opts?: { force?: boolean }) => Promise<{ action: string; reason?: string; ticket?: any; emptyCount?: number; [k: string]: any }>
}
