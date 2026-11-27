---
name: orca-cli
description: >-
  Operate Wakii-managed worktrees, folder contexts, terminals, repos, automations, worktree
  comments, and Wakii's embedded browser through the `orca` CLI. Use when the user says
  "$orca-cli", "Wakii worktree", "child worktree", "spawn codex/claude in a worktree",
  "read/wait/send Wakii terminal", "handoff" / "handover" / "give this to another agent", or
  "Wakii browser". Prefer it over raw git worktree, ad hoc PTYs, or Computer Use when Wakii
  state is involved. Use Computer Use only when a visible window needs GUI control that a
  CLI, filesystem, or API cannot do.
  "Wakii browser". Also use for opening, testing, screenshotting, or checking how a local or
  external web page renders while working in Wakii, unless the user or project names another
  browser tool; plain HTTP or API calls (curl, fetch) do not need it. Prefer it over raw git
  worktree, ad hoc PTYs, or Computer Use when Wakii state is involved. Use Computer Use only
  when a visible window needs GUI control that a CLI, filesystem, or API cannot do.
---

# Wakii CLI

This discovery stub loads the version-matched guide from the Wakii executable used for this session.

## Resolve the CLI for this session

Choose the executable once and reuse it for every later command:

- If the `ORCA_CLI_COMMAND` environment variable is set, use its value. Wakii exports this
  for managed WSL sessions.
- Otherwise, in a dev checkout whose session exposes `ORCA_DEV_REPO_ROOT`, use `orca-dev`.
- Otherwise, on Linux outside a Wakii-managed terminal, use `orca-ide`. Never run bare
  `orca` there — outside Wakii's terminals it normally resolves to the
  GNOME Orca screen reader (`/usr/bin/orca`) and starts speech on the user's machine.
- Otherwise, use `orca`.

Below, `WAKII` is a placeholder for the executable you resolved. Substitute it before
running anything; do not create a shell variable or run `WAKII` literally. This works the
same way in POSIX shells, PowerShell, and cmd.exe.

If the selected executable cannot run, report its exact error and stop. Do not fall through
to another executable, which could silently target a different Wakii build.

## Load the version-matched guide before running Wakii commands

```text
ORCA skills get orca-cli
```

Prefer `--json`. Use the selected executable's `--help` for commands or flags the guide does
not cover. If a command reports that Wakii is not running, start it with `WAKII open --json`
and retry. If it fails with `runtime_access_denied`, your sandbox blocked the connection:
re-run it with escalated permissions, and do not run `WAKII open` or restart Wakii. If
`skills get` is unknown, explain that updating Wakii restores the guide; use `--help` for
read-only discovery and do not guess unsupported commands.
