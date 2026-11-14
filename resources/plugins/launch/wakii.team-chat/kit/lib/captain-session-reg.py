#!/usr/bin/env python3
# captain-session-reg.py — HOI-25 slice 2 (pane persistence): ghi session-id
# claude của pane vào kv team-chat.db. Gọi từ kit/bin/hook-session-start
# (SessionStart hook orca đã inject MỌI pane): stdin JSON có session_id + cwd,
# env ORCA_PANE_KEY = tabId:leafId (khớp field tabId/leafId của
# `orca terminal list --json` — map về handle lúc respawn).
# Lệnh: record (đọc stdin) — upsert kv captain.session.pane.<paneKey>.
# Fail-safe TỔNG THỂ: mọi lỗi (DB thiếu, env thiếu, JSON hỏng) → exit 0 im —
# hook SessionStart không bao giờ được phá claude (parity hook-session-start).
import json
import os
import sqlite3
import sys


def db_path():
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


def parse_payload(raw):
    """SessionStart stdin JSON → (pane_key, session_id, cwd). Thiếu gì → rỗng."""
    try:
        d = json.loads(raw or "{}")
    except Exception:
        return "", "", ""
    if not isinstance(d, dict):
        return "", "", ""
    sid = d.get("session_id") or ""
    cwd = d.get("cwd") or ""
    return os.environ.get("ORCA_PANE_KEY") or "", str(sid), str(cwd)


def record(raw):
    pane_key, sid, cwd = parse_payload(raw)
    if not pane_key or not sid:
        return False
    db = sqlite3.connect(db_path(), timeout=5)
    try:
        db.execute("PRAGMA busy_timeout=5000")
        db.execute(
            "INSERT OR REPLACE INTO kv (key, value, updated_at) VALUES (?, ?, ?)",
            ("captain.session.pane." + pane_key,
             json.dumps({"sessionId": sid, "cwd": cwd}, ensure_ascii=False),
             int(__import__("time").time() * 1000)))
        db.commit()
    finally:
        db.close()
    return True


def main():
    try:
        record(sys.stdin.read())
    except Exception:
        pass  # fail-safe: nuốt mọi lỗi — hook không phá claude
    sys.exit(0)


if __name__ == "__main__":
    main()
