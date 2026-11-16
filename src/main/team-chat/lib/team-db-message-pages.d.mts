/** Ambient declarations for the verbatim copy of the plugin's team-db-message-pages.mjs (HOI-59 SF-1). */
export declare const readTailFromDb: () => string[]
export declare const readOlderFromDb: (
  channel: string,
  beforeAt: number,
  limit?: number
) => string[]
