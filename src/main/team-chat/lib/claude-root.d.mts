/** Ambient declarations for the verbatim copy of the plugin's claude-root.mjs (HOI-59 SF-3). */
export declare const homeDir: () => string
export declare const chatDir: string
export declare const claudeRoot: () => string
export declare const resolveClaudePath: (...segments: string[]) => string
export declare const resolveDbPath: (env?: string, platform?: string, home?: string) => string
export declare const defaultDbPath: () => string
