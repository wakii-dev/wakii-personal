/** Stable git/gh/glab execution entry point; implementations live in command-runner. */
// Lightweight consumers can import exec-error directly to avoid runner dependencies.
export { extractExecError, parseRetryAfterMs } from './command-runner/process-capture/exec-error'

export { setDefaultWslDistroOverride } from './command-runner/host-routing/wsl-command-resolution'
export {
  awaitWindowsHostGitEnvironmentReady,
  configureWindowsHostGitEnvironmentReadiness
} from './command-runner/host-routing/windows-host-git-environment'
export { DEFAULT_GIT_MAX_BUFFER } from './command-runner/git-exec-options'

export {
  gitOptionalLocksDisabledEnv,
  nonInteractiveGitEnv,
  promptGuardGitEnv,
  promptGuardShellEnv,
  untranslatedGitOutputEnv
} from './command-runner/git-environment/git-process-env'
export { gitExecFileAsync, gitExecFileAsyncBuffer } from './command-runner/git-exec-file'
export { gitExecFileSync } from './command-runner/git-exec-file-sync'
export { commandExecFileAsync } from './command-runner/process-capture/command-exec-file'
export { gitStreamStdout, type GitStreamResult } from './command-runner/git-stream-stdout'
export {
  gitSpawn,
  gitSpawnAfterWindowsEnvironmentReady,
  withGitAdmission
} from './command-runner/git-spawn'
export { isTransientGhError } from './command-runner/hosted-cli/gh-retry-policy'
export { applyGhHostToArgs } from './command-runner/hosted-cli/gh-host-args'
export { ghExecFileAsync, ghExecFileWithScopeAsync } from './command-runner/hosted-cli/gh-exec-file'
export {
  glabExecFileAsync,
  redirectPortedHostnameToEnv
} from './command-runner/hosted-cli/glab-exec-file'
export { wslAwareSpawn } from './command-runner/host-routing/wsl-aware-spawn'
export { translateWslOutputPaths } from './command-runner/host-routing/wsl-path-translation'
