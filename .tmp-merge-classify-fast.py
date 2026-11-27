import subprocess, sys, json, os
sys.stdout.reconfigure(encoding='utf-8', errors='replace')
BASE = '5ff661378bdb8c00e4000555dbbb9336e8a16a16'
FORK = 'wakii-dev-backup-20261127'
OURS = 'HEAD'

def tree_blobs(ref):
    out = subprocess.run(['git', 'ls-tree', '-r', '--format=%(objectname) %(path)', ref],
                         capture_output=True, text=True, encoding='utf-8', errors='replace').stdout
    d = {}
    for line in out.split('\n'):
        if not line:
            continue
        sha, _, path = line.partition(' ')
        d[path] = sha
    return d

print('loading trees...', flush=True)
base_t = tree_blobs(BASE)
fork_t = tree_blobs(FORK)
ours_t = tree_blobs(OURS)
print('trees loaded', flush=True)

conflicted = [l for l in subprocess.run(['git', 'diff', '--name-only', '--diff-filter=U'],
              capture_output=True, text=True, encoding='utf-8', errors='replace').stdout.split('\n') if l]
print('conflicted:', len(conflicted), flush=True)

fork_changed = set(l for l in subprocess.run(['git', 'diff', '--name-only', BASE, FORK],
                   capture_output=True, text=True, encoding='utf-8', errors='replace').stdout.split('\n') if l)
org_changed = set(l for l in subprocess.run(['git', 'diff', '--name-only', BASE, OURS],
                  capture_output=True, text=True, encoding='utf-8', errors='replace').stdout.split('\n') if l)

take_theirs, take_ours, manual = [], [], []
for f in conflicted:
    fd = f in fork_changed
    od = f in org_changed
    if fd and not od:
        take_theirs.append(f); continue
    if od and not fd:
        take_ours.append(f); continue
    b = base_t.get(f)
    fv = fork_t.get(f)
    ov = ours_t.get(f)
    if fv == b and ov != b:
        take_ours.append(f)
    elif ov == b and fv != b:
        take_theirs.append(f)
    else:
        manual.append(f)

tmp = os.environ['TEMP']
with open(os.path.join(tmp, 'merge-classify.json'), 'w', encoding='utf-8') as fh:
    json.dump({'theirs': take_theirs, 'ours': take_ours, 'manual': manual}, fh, ensure_ascii=False)
print('take theirs (fork):', len(take_theirs))
print('take ours (org):   ', len(take_ours))
print('manual both-changed:', len(manual))
