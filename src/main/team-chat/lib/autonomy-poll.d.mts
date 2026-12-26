/** Ambient declarations for the verbatim copy of the plugin's autonomy-poll.mjs (HOI-59 SF-3). */
export declare function createAutonomyPoll(deps: unknown): {
  pollTick: (rooms: Iterable<string>, signals?: { force?: string[] | unknown }) => Promise<unknown>
  lastPollAtOf: () => number
}
