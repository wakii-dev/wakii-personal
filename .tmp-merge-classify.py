import subprocess, sys, json
sys.stdout.reconfigure(encoding='utf-8', errors='replace')
BASE = '5ff661378bdb8c00e4000555dbbb9336e8a16a16'
FORK = 'wakii-dev-backup-20261127'
OURS = 'HEAD'

def run(args):
    return subprocess.run(['git'] + args, capture_output=True, text=True,
                          encoding='utf-8', errors='replace').stdout.split('\n')

def blob(ref, path):
    r = subprocess.run(['git', 'rev-parse', '-q', '--verify', f'{ref}:{path}'],
                       capture_output=True, text=True)
    return r.stdout.strip() or None

conflicted = [l for l in run(['diff', '--name-only', '--diff-filter=U']) if l]
print('conflicted:', len(conflicted))

fork_changed = set(l for l in run(['diff', '--name-only', BASE, FORK]) if l)
org_changed = set(l for l in run(['diff', '--name-only', BASE, OURS]) if l)
print('fork changed since base:', len(fork_changed))
print('org changed since base:', len(org_changed))

take_theirs, take_ours, manual = [], [], []
for f in conflicted:
    fd = f in fork_changed
    od = f in org_changed
    if fd and not od:
        take_theirs.append(f)
    elif od and not fd:
        take_ours.append(f)
    else:
        # both in changed sets — compare blobs against base
        b = blob(BASE, f)
        fv = blob(FORK, f)
        ov = blob(OURS, f)
        if fv == b and ov is not None and ov != b:
            take_ours.append(f)
        elif ov == b and fv is not None and fv != b:
            take_theirs.append(f)
        else:
            manual.append(f)

json.dump({'theirs': take_theirs, 'ours': take_ours, 'manual': manual},
          open(r'C:\Users\hoivk\AppData\Local\Temp\merge-classify.json', 'w'))
print('auto take theirs (fork):', len(take_theirs))
print('auto take ours (org):  ', len(take_ours))
print('manual both-changed:   ', len(manual))
