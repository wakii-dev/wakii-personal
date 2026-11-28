import type {
  GitCommitAction,
  GitCommitActionResult
} from '../../../shared/git/commands/git-commit-action'
import { ipcRenderer } from 'electron'

export const gitSequencerApi = {
  sequencerAbort: (args: {
    worktreePath: string
    operation: GitCommitAction
    connectionId?: string
  }): Promise<void> => ipcRenderer.invoke('git:sequencerAbort', args),
  sequencerContinue: (args: {
    worktreePath: string
    operation: GitCommitAction
    connectionId?: string
  }): Promise<GitCommitActionResult | void> => ipcRenderer.invoke('git:sequencerContinue', args)
}

export const gitCommitMessageApi = {
  generateCommitMessage: (args: {
    worktreePath: string
    worktreeId?: string
    repoId?: string
    connectionId?: string
    sourceControlAiResolvedParams?: unknown
    sourceControlAi?: unknown
    agentCmdOverrides?: Record<string, string>
  }) => ipcRenderer.invoke('git:generateCommitMessage', args),
  discoverCommitMessageModels: (args: {
    agentId: string
    worktreePath?: string
    connectionId?: string
  }) => ipcRenderer.invoke('git:discoverCommitMessageModels', args),
  cancelGenerateCommitMessage: (args: {
    worktreePath: string
    connectionId?: string
  }): Promise<void> => ipcRenderer.invoke('git:cancelGenerateCommitMessage', args)
}
