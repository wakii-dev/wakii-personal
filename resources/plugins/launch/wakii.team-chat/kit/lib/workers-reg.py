#!/usr/bin/env python3
# workers-reg.py — mọi mutation .workers.json qua flock + atomic tmp+rename.
# Fix wipe-race: RMW inline từng writer xoá nhầm entry sống + mất hàng khi 2 writer chéo.
# Lệnh: put <pane> k=v... (at tự gắn ms) · pop <pane> · pop-match k=v... (room rỗng = general)
import fcntl, json, os, sys, time

ROOM_DEFAULT = "general"

def load(path):
    try:
        with open(path, encoding="utf-8") as f: return json.load(f)
    except Exception: return {}

def save(path, reg):
    d = os.path.dirname(path)
    os.makedirs(d, exist_ok=True)
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(reg, f, ensure_ascii=False, indent=1)
        f.flush(); os.fsync(f.fileno())
    os.replace(tmp, path)  # atomic trên cùng FS — reader không bao giờ thấy file dở

def matches(e, kv):
    for k, v in kv.items():
        cur = e.get(k, ROOM_DEFAULT) if k == "room" else e.get(k, "")
        if str(cur) != v: return False
    return True

def main():
    root = os.environ.get("WAKII_CLAUDE_HOME") or os.path.join(os.path.expanduser("~"), ".claude")
    path = os.environ.get("TEAM_WORKERS_REG") or os.path.join(root, "chat", ".workers.json")
    cmd = sys.argv[1] if len(sys.argv) > 1 else ""
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path + ".lock", "a") as lf:
        fcntl.flock(lf, fcntl.LOCK_EX)
        reg = load(path)
        if cmd == "put":  # put <pane> k=v... — value giữ nguyên string, at = now ms
            pane, kv = sys.argv[2], dict(a.split("=", 1) for a in sys.argv[3:])
            reg[pane] = {**kv, "at": int(time.time() * 1000)}
            save(path, reg)
        elif cmd == "pop":  # pop <pane> — in pane khi đã xoá
            pane = sys.argv[2]
            if reg.pop(pane, None) is not None:
                save(path, reg); print(pane)
        elif cmd == "pop-match":  # pop-match k=v... — in các pane đã xoá, mỗi pane 1 dòng
            kv = dict(a.split("=", 1) for a in sys.argv[2:])
            hit = [p for p, e in reg.items() if isinstance(e, dict) and matches(e, kv)]
            for p in hit: reg.pop(p)
            if hit:
                save(path, reg)
                print("\n".join(hit))
        else:
            sys.exit(f"workers-reg: lệnh lạ {cmd!r} (put|pop|pop-match)")

if __name__ == "__main__":
    main()
