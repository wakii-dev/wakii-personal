/** Ambient declarations for the verbatim copy of the plugin's session-report.mjs (HOI-59 SF-3). */
export declare function buildSessionReport(input: {
  active?: unknown[]
  lastDone?: { identifier: string; title: string } | null
  room?: string
}): string
export declare function maybePostSessionReport(input: {
  room: string
  buildReport: () => string
  getReportAt: (room: string) => number
  setReportAt: (room: string, at: number) => void
  announce: (room: string, text: string) => unknown
  log?: (m: string) => void
}): Promise<void>
