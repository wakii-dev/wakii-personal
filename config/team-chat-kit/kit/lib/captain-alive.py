#!/usr/bin/env python3
# captain-alive.py — alive-check captain cho team-captain-spawn (tách từ inline
# heredoc của bin để test được — task_5a37ab65eea8).
# Đầu vào: argv[1] = orca bin, argv[2] = room (rỗng = bất kỳ captain sống).
# Đầu ra: handle captain sống (in dòng đầu) hoặc im (exit 0) → caller spawn.
# Nguồn sự thật "online": row DB workers name=captain PHẢI còn thấy trong
# terminal list live của CÙNG instance (DB theo ORCA_APP_DATA/ORCA_USER_DATA_PATH,
# CLI resolve daemon theo ORCA_USER_DATA_PATH — 2 var bị orcaCliEnv pin cùng
# instance). Row mà pane không còn trong live set = row stale → không in → spawn.
# So khớp handle 2 chiều prefix (REG pane có thể dạng ngắn) — parity
# supervisor.mjs handleMatch; handle rỗng trong list không khớp gì.
import json
import os
import sqlite3
import subprocess
import sys


def dbp():
    env = os.environ.get("ORCA_APP_DATA") or os.environ.get("ORCA_USER_DATA_PATH")
    home = os.path.expanduser("~")
    if env:
        return os.path.join(env, "team-chat", "team-chat.db")
    if sys.platform == "darwin":
        return os.path.join(home, "Library", "Application Support", "orca", "team-chat", "team-chat.db")
    if sys.platform == "win32":
        base = os.environ.get("APPDATA") or os.path.join(home, "AppData", "Roaming")
        return os.path.join(base, "orca", "team-chat", "team-chat.db")
    base = os.environ.get("XDG_CONFIG_HOME") or os.path.join(home, ".config")
    return os.path.join(base, "orca", "team-chat", "team-chat.db")


def matches(pane, handle):
    return bool(pane) and bool(handle) and (
        pane == handle or handle.startswith(pane) or pane.startswith(handle)
    )


def main():
    try:
        db = sqlite3.connect(dbp(), timeout=5)
    except Exception:
        sys.exit(0)
    try:
        panes = [(p, r) for p, r in db.execute(
            "SELECT pane, room FROM workers WHERE name = 'captain'").fetchall()]
    except Exception:
        sys.exit(0)
    if not panes:
        sys.exit(0)
    try:
        out = subprocess.run([sys.argv[1], "terminal", "list", "--json"],
                             capture_output=True, text=True, timeout=15).stdout
        terms = json.loads(out).get("result", {}).get("terminals", [])
    except Exception:
        sys.exit(0)
    live = [(t.get("handle") or "") for t in terms]
    room = sys.argv[2] if len(sys.argv) > 2 else ""
    for p, r in panes:
        if room and r != room:
            continue
        if any(matches(p, h) for h in live):
            print(p)
            break


if __name__ == "__main__":
    main()
