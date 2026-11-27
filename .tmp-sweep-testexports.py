import subprocess, sys, os
sys.stdout.reconfigure(encoding='utf-8', errors='replace')
FORK = 'wakii-dev-backup-20261127'

def show(path):
    r = subprocess.run(['git', 'show', f'{FORK}:{path}'], capture_output=True, text=True,
                       encoding='utf-8', errors='replace')
    return r.stdout if r.returncode == 0 else None

def head_text(path):
    if not os.path.exists(path):
        return None
    try:
        return open(path, encoding='utf-8', errors='replace').read()
    except OSError:
        return None

changed = [l for l in subprocess.run(['git', 'diff', '--name-only', 'HEAD', FORK],
             capture_output=True, text=True, encoding='utf-8', errors='replace').stdout.split('\n') if l]
print('files differing HEAD vs backup:', len(changed), flush=True)

candidates = []
for path in changed:
    if not path.endswith('.ts'):
        continue
    bk = show(path)
    if bk is None or 'ForTests' not in bk:
        continue
    cur = head_text(path)
    if cur is None:
        continue  # file not in merged tree (deleted) — importer would fail loudly already
    # does HEAD lack an export that backup has? compare exported ForTests symbols
    bk_syms = set()
    for line in bk.split('\n'):
        if 'ForTests' in line and ('export' in line or 'export function' in line):
            pass
    import re
    bk_syms = set(re.findall(r'export (?:async )?(?:function|const) (\w*ForTests\w*)', bk))
    cur_syms = set(re.findall(r'export (?:async )?(?:function|const) (\w*ForTests\w*)', cur))
    lost = bk_syms - cur_syms
    if lost:
        candidates.append((path, sorted(lost)))
        print('LOST:', path[:90], sorted(lost), flush=True)

print('candidates to restore:', len(candidates), flush=True)
with open(os.path.join(os.environ['TEMP'], 'testexport-lost.json'), 'w', encoding='utf-8') as fh:
    json.dump([{'path': p, 'lost': l} for p, l in candidates], fh, ensure_ascii=False, indent=1)
