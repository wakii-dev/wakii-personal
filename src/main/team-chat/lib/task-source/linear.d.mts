/** Ambient declarations for the verbatim copy of the plugin's task-source/linear.mjs (HOI-59 SF-3). */
export declare const LINEAR_KIND: string
export declare function filterLinearIssues(issues: any[], opts?: { projectId?: string; stateIds?: string[]; updatedSince?: number | null }): any[]
export declare function normalizeCatalog(rawProjects: any, rawStates: any, fetchedAt?: number): unknown
export declare function catalogStatesAsNames(states: any): string[]
export declare function createLinearSource(deps?: any): {
  fetchIssues: (input: { projectId?: string; stateIds?: string[]; updatedSince?: number | null }) => Promise<any[]>
  comment: (issueId: string, text: string) => Promise<unknown>
  fetchCatalog?: () => Promise<unknown>
}
