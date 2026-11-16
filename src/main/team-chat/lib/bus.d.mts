/** Ambient declarations for the verbatim copy of the plugin's bus.mjs (HOI-59 SF-3). */
export declare const TAIL_MAX_JSON_BYTES: number
export declare const readTail: () => Promise<string[]>
export declare const readOlder: (channel: string, beforeAt: number, limit?: number) => Promise<string[]>
export declare const normalizeChannel: (raw: string) => string
export declare const appendLine: (msg: { from: string; role?: string; channel: string; text: string; at?: number }) => Promise<void>
export declare const chatLog: string
export declare const homeDir: () => string
export declare const chatDir: string
