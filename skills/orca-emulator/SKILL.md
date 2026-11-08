---
name: orca-emulator
description: >-
  iOS Simulator control from inside Wakii, with the live device view in Wakii's
  emulator pane. Use when driving a booted Apple Simulator on macOS: taps,
  gestures, typing, hardware buttons, rotation, and the accessibility tree, or
  when an iOS change needs simulator evidence. For an Android device or emulator
  use the Android emulator skill; build and install the app with xcodebuild or
  simctl first.
license: Apache-2.0
---

# Wakii Emulator

This discovery stub loads the version-matched guide from the Wakii executable used for this session.

Prefer Wakii over raw `serve-sim` or direct `simctl` for simulator control inside Wakii; it
handles device scoping, helper lifecycle, and worktree context.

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
ORCA skills get orca-emulator
```

Prefer `--json`. Use the selected executable's `--help` for commands or flags the guide does
not cover. If a command reports that Wakii is not running, start it with `WAKII open --json`
and retry. If it fails with `runtime_access_denied`, your sandbox blocked the connection:
re-run it with escalated permissions, and do not run `WAKII open` or restart Wakii. If
`skills get` is unknown, explain that updating Wakii restores the guide; use `--help` for
read-only discovery and do not guess unsupported commands.
