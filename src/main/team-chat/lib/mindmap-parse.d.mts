/** Ambient declarations for the verbatim copy of the plugin's mindmap-parse.mjs (HOI-59 SF-1). */
export declare function parseMindmap(path: string): {
  text: string
  depth: number
  children?: Array<{ text: string; depth: number; children?: unknown[] }>
} | null
