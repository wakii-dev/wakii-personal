/** Ambient declarations for the verbatim copy of the plugin's task-source/linear.mjs (HOI-59 SF-3). */
export declare const LINEAR_KIND: string
export declare function filterLinearIssues(
  issues: unknown[],
  opts?: { projectId?: string; stateIds?: string[]; updatedSince?: number | null }
): unknown[]
export declare function normalizeCatalog(
  rawProjects: unknown,
  rawStates: unknown,
  fetchedAt?: number
): unknown
export declare function catalogStatesAsNames(states: unknown): { id: string; name: string }[]
export declare function createLinearSource(deps?: unknown): {
  fetchIssues: (input: {
    projectId?: string
    stateIds?: string[]
    updatedSince?: number | null
  }) => Promise<unknown[]>
  comment: (issueId: string, text: string) => Promise<unknown>
  fetchCatalog?: () => Promise<unknown>
  listProjects: () => Promise<{ id: string; name?: string; teamKeys: string[] }[]>
  listStates: (teamKey: string) => Promise<{ id: string; name?: string }[]>
}
