/** Ambient declarations for the verbatim copy of the plugin's claude-root.mjs (HOI-59 SF-1). */
export declare function homeDir(): string
export declare function baseClaudeHome(env?: string | undefined, home?: string): string
export declare const chatDir: string
export declare function resolveDbPath(
  env?: string | undefined,
  platform?: string,
  home?: string
): string
export declare function defaultDbPath(): string
export declare function claudeRoot(): string
