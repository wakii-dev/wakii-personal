#!/usr/bin/env python3
# workers-reg.py — mọi mutation REG (DB-only CEO 10/11): bảng workers trong
# team-chat.db. Upsert theo pane từng hàng — hết RMW full-file nên không còn
# wipe-race; busy_timeout + WAL của plugin lo serialize giữa các process.
# Lệnh: put <pane> k=v... (at tự gắn ms) · pop <pane> · pop-match k=v... (room rỗng = general)
import json, os, sqlite3, sys, time

ROOM_DEFAULT = "general"

# Cột chuẩn hoá của bảng workers — k=v ngoài map này rơi vào meta JSON.
COLUMN_MAP = {"name": "name", "room": "room", "provider": "provider", "agent": "agent",
              "worktree": "worktree", "task": "task", "run": "run", "dispatch": "dispatch",
              "at": "hired_at"}

def db_path():
    env = os.environ.get("ORCA_APP_DATA") or os.environ.get("ORCA_USER_DATA_PATH")  # dev: daemon inject ORCA_USER_DATA_PATH vào pane shell, không có ORCA_APP_DATA
    home = os.path.expanduser("~")
    if env: return os.path.join(env, "team-chat", "team-chat.db")
    if sys.platform == "darwin":
        return os.path.join(home, "Library", "Application Support", "orca", "team-chat", "team-chat.db")
    if sys.platform == "win32":
        base = os.environ.get("APPDATA") or os.path.join(home, "AppData", "Roaming")
        return os.path.join(base, "orca", "team-chat", "team-chat.db")
    base = os.environ.get("XDG_CONFIG_HOME") or os.path.join(home, ".config")
    return os.path.join(base, "orca", "team-chat", "team-chat.db")

def matches(e, kv):
    for k, v in kv.items():
        cur = e.get(k, ROOM_DEFAULT) if k == "room" else e.get(k, "")
        if str(cur) != v: return False
    return True

def main():
    cmd = sys.argv[1] if len(sys.argv) > 1 else ""
    db = sqlite3.connect(db_path(), timeout=5)
    db.execute("PRAGMA busy_timeout=5000")
    if cmd == "put":  # put <pane> k=v... — value giữ nguyên string, at = now ms
        pane, kv = sys.argv[2], dict(a.split("=", 1) for a in sys.argv[3:])
        kv["at"] = int(time.time() * 1000)
        try:
            row = db.execute("SELECT meta FROM workers WHERE pane = ?", (pane,)).fetchone()
            meta = json.loads((row[0] if row else None) or "{}")
        except sqlite3.OperationalError:
            sys.exit(f"workers-reg: team-chat.db chưa init (plugin chưa start?) — REG không được ghi.")
        cols, vals, meta_kv = [], [], {}
        for k, v in kv.items():
            col = COLUMN_MAP.get(k)
            if col: cols.append(col); vals.append(v)
            else: meta_kv[k] = v
        if "room" not in cols:  # schema room NOT NULL — thiếu room = general (hợp đồng cũ)
            cols.append("room"); vals.append(ROOM_DEFAULT)
        # HOI-44: merge meta (không đè) — re-register/respawn phải giữ fileScope
        # + meta cũ, chỉ cập nhật key mới truyền vào.
        meta.update(meta_kv)
        cols += ["meta"]; vals += [json.dumps(meta, ensure_ascii=False)]
        updates = ",".join(f"{c}=excluded.{c}" for c in cols)
        db.execute(
            f"INSERT INTO workers (pane, {','.join(cols)}) VALUES ({','.join('?' * (len(cols) + 1))}) "
            f"ON CONFLICT(pane) DO UPDATE SET {updates}",
            [pane] + vals)
        db.commit()
    elif cmd == "pop":  # pop <pane> — in pane khi đã xoá
        pane = sys.argv[2]
        cur = db.execute("DELETE FROM workers WHERE pane = ?", (pane,))
        if cur.rowcount:
            db.commit(); print(pane)
    elif cmd == "pop-match":  # pop-match k=v... — in các pane đã xoá, mỗi pane 1 dòng
        kv = dict(a.split("=", 1) for a in sys.argv[2:])
        hit = []
        for pane, name, room, provider, agent, wt, task, run, disp, meta_raw in db.execute(
                "SELECT pane, name, room, provider, agent, worktree, task, run, dispatch, meta FROM workers").fetchall():
            try: m = json.loads(meta_raw or "{}")
            except Exception: m = {}
            e = {**m, "name": name, "room": room or ROOM_DEFAULT, "provider": provider, "agent": agent,
                 "worktree": wt, "task": task, "run": run, "dispatch": disp}
            if matches(e, kv): hit.append(pane)
        for p in hit:
            db.execute("DELETE FROM workers WHERE pane = ?", (p,))
        if hit:
            db.commit()
            print("\n".join(hit))
    else:
        sys.exit(f"workers-reg: lệnh lạ {cmd!r} (put|pop|pop-match)")

if __name__ == "__main__":
    main()
