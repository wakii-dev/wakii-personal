import subprocess, sys, json, os
sys.stdout.reconfigure(encoding='utf-8', errors='replace')
BASE = '5ff661378bdb8c00e4000555dbbb9336e8a16a16'
FORK = 'wakii-dev-backup-20261127'
OURS = 'HEAD'

WAKII_THEIRS = ['src/main/team-chat/', 'config/team-chat-kit/', 'docs/superpowers/',
                '.wakii/', 'config/scripts/rehash-kit.mjs', 'config/scripts/kit-rehash-check.mjs',
                'resources/plugins/launch/wakii.team-chat']
ORG_OURS = ['cloud/apps/relay', 'cloud/packages/', '.github/actions/', 'docker/',
            'config/org-chat-kit/']

def side_override(path):
    for p in WAKII_THEIRS:
        if path.startswith(p):
            return 'theirs'
    for p in ORG_OURS:
        if path.startswith(p):
            return 'ours'
    return None

def git(args, **kw):
    return subprocess.run(['git'] + args, capture_output=True, text=True,
                          encoding='utf-8', errors='replace', **kw)

print('numstat...', flush=True)
fork_delta = {}
out = git(['diff', '--numstat', BASE, FORK]).stdout
for line in out.split('\n'):
    parts = line.split('\t')
    if len(parts) == 3:
        a, d, p = parts
        fork_delta[p] = (0 if a == '-' else int(a)) + (0 if d == '-' else int(d))
org_delta = {}
out = git(['diff', '--numstat', BASE, OURS]).stdout
for line in out.split('\n'):
    parts = line.split('\t')
    if len(parts) == 3:
        a, d, p = parts
        org_delta[p] = (0 if a == '-' else int(a)) + (0 if d == '-' else int(d))

status = git(['status', '--porcelain']).stdout
conflicted = []
for line in status.split('\n'):
    if len(line) >= 2 and line[:2] in ('UU', 'AA', 'DU', 'UD', 'AU', 'UA', 'DD'):
        conflicted.append((line[:2], line[3:].strip()))
print('remaining conflicted:', len(conflicted), flush=True)

theirs_files, ours_files, rm_files, fallback = [], [], [], []
for st, path in conflicted:
    override = side_override(path)
    fd = fork_delta.get(path, 0)
    od = org_delta.get(path, 0)
    if override:
        side = override
    elif st == 'DU':
        side = 'ours'
    elif st == 'UD':
        side = 'ours'
    elif fd == 0 and od > 0:
        side = 'ours'
    elif od == 0 and fd > 0:
        side = 'theirs'
    elif fd >= od:
        side = 'theirs'
    else:
        side = 'ours'
    if st in ('DU', 'UD') and side == 'ours':
        rm_files.append(path)
    elif st in ('DU', 'UD'):
        fallback.append((side, path))
    elif side == 'theirs':
        theirs_files.append(path)
    else:
        ours_files.append(path)

def batch_checkout(flag, files):
    if not files:
        return
    for i in range(0, len(files), 200):
        chunk = files[i:i + 200]
        git(['checkout', flag, '--'] + chunk)
        git(['add', '--'] + chunk)
        print(f'  {flag} batch {i // 200 + 1}: {len(chunk)} files', flush=True)

batch_checkout('--theirs', theirs_files)
batch_checkout('--ours', ours_files)
if rm_files:
    for i in range(0, len(rm_files), 200):
        git(['rm', '-q', '--force', '--'] + rm_files[i:i + 200])
    print(f'  rm batch: {len(rm_files)} files', flush=True)
for side, path in fallback:
    ref = FORK if side == 'theirs' else OURS
    git(['checkout', ref, '--', path])
    git(['add', '--', path])

left = [l for l in git(['diff', '--name-only', '--diff-filter=U']).stdout.split('\n') if l]
print('BATCH DONE. remaining:', len(left), flush=True)
if left:
    with open(os.path.join(os.environ['TEMP'], 'merge-remaining2.txt'), 'w', encoding='utf-8') as fh:
        fh.write('\n'.join(left))
