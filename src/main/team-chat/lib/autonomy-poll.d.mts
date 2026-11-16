/** Ambient declarations for the verbatim copy of the plugin's autonomy-poll.mjs (HOI-59 SF-3). */
export declare function createAutonomyPoll(deps: any): {
  pollTick: (rooms: Iterable<string>, signals?: { force?: string[] | unknown }) => Promise<any>
  lastPollAtOf: () => number
}
