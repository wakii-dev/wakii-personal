#!/bin/bash
# resolve-orca-bin.sh — Cross-platform orca binary resolver (macOS + Windows Git Bash).
# Bộ tìm orca đa nền tảng (macOS + Windows Git Bash).
# Source this file: sets ORCA_BIN to the resolved path.
# Respects env override ORCA_BIN if already set and executable.
_resolve_orca_bin() {
  # 1. Env override wins if executable
  if [ -n "${ORCA_BIN:-}" ] && [ -x "${ORCA_BIN}" ]; then return; fi
  local _c
  # 2. PATH first (dev builds / symlinks)
  if _c="$(command -v orca 2>/dev/null)" && [ -x "$_c" ]; then
    ORCA_BIN="$_c"; return
  fi
  # 3. macOS install candidates
  for _c in \
      /opt/homebrew/bin/orca \
      /usr/local/bin/orca \
      "/Applications/Wakii.app/Contents/Resources/bin/orca" \
      "/Applications/Orca.app/Contents/Resources/bin/orca"; do
    [ -x "$_c" ] && { ORCA_BIN="$_c"; return; }
  done
  # 4. Windows (Git Bash): LOCALAPPDATA → convert backslash → check .exe + no-ext
  local _base
  if [ -n "${LOCALAPPDATA:-}" ]; then
    _base="$(printf '%s' "$LOCALAPPDATA" | sed 's|\\|/|g')"
    for _c in \
        "${_base}/Programs/orca/resources/bin/orca.exe" \
        "${_base}/Programs/orca/resources/bin/orca"; do
      [ -x "$_c" ] && { ORCA_BIN="$_c"; return; }
    done
  fi
  # 5. Windows fallback: USERPROFILE/AppData
  if [ -n "${USERPROFILE:-}" ]; then
    _base="$(printf '%s' "$USERPROFILE" | sed 's|\\|/|g')"
    for _c in \
        "${_base}/AppData/Local/Programs/orca/resources/bin/orca.exe" \
        "${_base}/AppData/Local/Programs/orca/resources/bin/orca"; do
      [ -x "$_c" ] && { ORCA_BIN="$_c"; return; }
    done
  fi
  ORCA_BIN="${ORCA_BIN:-orca}"  # final fallback: PATH at runtime
}
_resolve_orca_bin
