import { describe, expect, it, vi } from 'vitest'
import { findRelayedShellAtPrompt } from './shell-prompt-readiness-probe'

// Mirrors the live process tree measured on this host: daemon -> /usr/bin/login -> the
// kiro-cli-term relay ("zsh (kiro-cli-term)") on the outer pty -> /bin/zsh --login on an inner pty.
const createHostDeps = () => {
  const processes = new Map([
    [100, { foreground: true, ttyPath: '/dev/ttys001', executablePath: '/usr/bin/login' }],
    [
      101,
      {
        foreground: true,
        ttyPath: '/dev/ttys001',
        executablePath: '/Users/x/.local/bin/kiro-cli-term'
      }
    ],
    [102, { foreground: true, ttyPath: '/dev/ttys000', executablePath: '/bin/zsh' }]
  ])
  const children = new Map([
    [100, [101]],
    [101, [102]],
    [102, []]
  ])
  const probeTty = vi.fn().mockResolvedValue('line-editor')
  return {
    probeTty,
    deps: {
      slavePath: '/dev/ttys001',
      isStale: () => false,
      listChildren: (pid: number) => Promise.resolve(children.get(pid) ?? []),
      readProcess: (pid: number) => Promise.resolve(processes.get(pid) ?? null),
      isExpectedShell: (executablePath: string) => Promise.resolve(executablePath.endsWith('/zsh')),
      probeTty
    }
  }
}

describe('findRelayedShellAtPrompt', () => {
  it('finds the real shell one level past a relay running on the outer tty', async () => {
    const { probeTty, deps } = createHostDeps()
    await expect(findRelayedShellAtPrompt(100, deps)).resolves.toBe(true)
    expect(probeTty).toHaveBeenCalledWith('/dev/ttys000')
  })

  it('rejects a shell that never reached its line-editor prompt', async () => {
    const { deps, probeTty } = createHostDeps()
    probeTty.mockResolvedValue('other')
    await expect(findRelayedShellAtPrompt(100, deps)).resolves.toBe(false)
  })

  it('stops at the depth bound so relay loops cannot scan the tree forever', async () => {
    const { deps } = createHostDeps()
    const readProcess = vi.fn(deps.readProcess)
    await expect(findRelayedShellAtPrompt(100, { ...deps, readProcess }, 1)).resolves.toBe(false)
    // Depth 1 may only look at the login's direct children, not the relay's shell.
    expect(readProcess.mock.calls.map(([pid]) => pid)).toEqual([101])
  })

  it('ignores children that lost the foreground or have no tty', async () => {
    const { probeTty, deps } = createHostDeps()
    probeTty.mockClear()
    const bg = {
      ...deps,
      readProcess: (pid: number) =>
        Promise.resolve(
          pid === 102
            ? { foreground: false, ttyPath: '/dev/ttys000', executablePath: '/bin/zsh' }
            : deps.readProcess(pid)
        )
    }
    await expect(findRelayedShellAtPrompt(100, bg)).resolves.toBe(false)
    expect(probeTty).not.toHaveBeenCalled()
  })
})
