#!/usr/bin/env python3
# file-scope-guard.py — HOI-44 phần 3: file lock chống giành file.
# Soi scope file trong spec/task (regex path có extension code) và đối chiếu
# với các lane đang sống trong room (bảng workers, ended_at IS NULL = lock tự
# nhả khi lane DONE/cancel). team-orch worker-start gọi TRƯỚC spawn — trùng
# file → TỪ CHỐI + đề xuất (xếp hàng hoặc tách worktree tạm).
#
# Usage: file-scope-guard.py <db> <room> <self-pane> <spec-file|->   # '-' = stdin
# Out JSON: {"ok": bool, "files": [..], "conflicts": [{"file","lane","pane"}], "lanes": n}
# Exit 0 kể cả khi trùng (verdict trong JSON; caller quyết) — lỗi đọc DB → ok=true
# fail-open kèm "error" (chặn spawn vì lỗi infra = hại pipeline).
import json, os, re, sqlite3, sys

EXTS = ('mjs|cjs|mts|cts|js|jsx|ts|tsx|py|sh|bash|json|md|css|scss|less|html|htm|'
        'yaml|yml|toml|swift|rs|go|rb|java|kt|kts|c|h|cpp|hpp|sql|vue|svelte|php')
FILE_RE = re.compile(r'(?:[\w@.-]+/)*[\w@.-]+\.(?:%s)\b' % EXTS)


def file_key(path):
    # So khớp theo 2 segment cuối (lib/team-db.mjs) — absolute vs repo-relative
    # cùng file vẫn trùng; index.ts khác thư mục không nhận nhầm.
    segs = path.replace('\\', '/').rstrip('/').split('/')
    return '/'.join(segs[-2:])


def extract_files(text):
    out = set()
    for m in FILE_RE.finditer(text or ''):
        out.add(file_key(m.group(0)))
    return sorted(out)


def lane_files(task, meta):
    files = set(extract_files(task))
    fs = (meta or {}).get('fileScope') or ''
    for f in fs.split('|'):
        if f:
            files.add(f)
    return files


def main():
    db_path, room, self_pane, spec_src = sys.argv[1], sys.argv[2], sys.argv[3] or '', sys.argv[4]
    text = sys.stdin.read() if spec_src == '-' else open(spec_src, encoding='utf-8', errors='replace').read()
    new_files = extract_files(text)
    try:
        db = sqlite3.connect(db_path, timeout=5)
        db.execute('PRAGMA busy_timeout=5000')
        rows = db.execute(
            'SELECT pane, name, task, meta FROM workers WHERE room = ? AND ended_at IS NULL',
            (room,)).fetchall()
    except Exception as e:
        print(json.dumps({'ok': True, 'files': new_files, 'conflicts': [], 'lanes': 0, 'error': str(e)},
                         ensure_ascii=False))
        return
    conflicts, lanes = [], 0
    for pane, name, task, meta_raw in rows:
        if pane == self_pane:
            continue
        try:
            meta = json.loads(meta_raw or '{}')
        except Exception:
            meta = {}
        lane = lane_files(task, meta)
        if not lane:
            continue
        lanes += 1
        for f in new_files:
            if f in lane:
                conflicts.append({'file': f, 'lane': name or 'worker', 'pane': pane})
    print(json.dumps({'ok': not conflicts, 'files': new_files, 'conflicts': conflicts, 'lanes': lanes},
                     ensure_ascii=False))


if __name__ == '__main__':
    main()
