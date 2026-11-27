import subprocess, sys, json, os
sys.stdout.reconfigure(encoding='utf-8', errors='replace')
BASE = '5ff661378bdb8c00e4000555dbbb9336e8a16a16'
FORK = 'wakii-dev-backup-20261127'
OURS = 'HEAD'

# Ownership overrides: path prefix -> side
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

def numstat(frm, to):
    out = subprocess.run(['git', 'diff', '--numstat', frm, to], capture_output=True,
                         text=True, encoding='utf-8', errors='replace').stdout
    d = {}
    for line in out.split('\n'):
        parts = line.split('\t')
        if len(parts) == 3:
            add, dele, path = parts
            add = 0 if add == '-' else int(add)
            dele = 0 if dele == '-' else int(dele)
            d[path] = add + dele
    return d

print('loading numstats...', flush=True)
fork_delta = numstat(BASE, FORK)
org_delta = numstat(BASE, OURS)
print('numstats loaded', flush=True)

status = subprocess.run(['git', 'status', '--porcelain'], capture_output=True,
                        text=True, encoding='utf-8', errors='replace').stdout
conflicted = []
for line in status.split('\n'):
    if len(line) >= 2 and line[:2] in ('UU', 'AA', 'DU', 'UD', 'AU', 'UA', 'DD'):
        conflicted.append((line[:2], line[3:].strip()))
print('conflicted:', len(conflicted), flush=True)

decisions = {'theirs': [], 'ours': [], 'delete': []}
log = []
for st, path in conflicted:
    override = side_override(path)
    fd = fork_delta.get(path, 0)
    od = org_delta.get(path, 0)
    if override:
        side = override
    elif st == 'DU':  # org kept, fork deleted -> org version exists & evolved? fork deleted it
        side = 'ours'
    elif st == 'UD':  # fork deleted, org modified -> keep org's modified version
        side = 'ours'
    elif fd == 0 and od > 0:
        side = 'ours'
    elif od == 0 and fd > 0:
        side = 'theirs'
    elif fd >= od:
        side = 'theirs'
    else:
        side = 'ours'
    if st in ('DU', 'UD'):
        if side == 'theirs':
            subprocess.run(['git', 'checkout', '--theirs', '--', path], capture_output=True)
            subprocess.run(['git', 'add', '--', path])
        else:
            subprocess.run(['git', 'rm', '--force', '-q', '--', path], capture_output=True)
        decisions[side].append(path)
        log.append(f'{st} {side} {path}')
        continue
    flag = '--theirs' if side == 'theirs' else '--ours'
    r = subprocess.run(['git', 'checkout', flag, '--', path], capture_output=True, text=True)
    if r.returncode != 0:
        # AA/DD edge: try rm + checkout from side ref
        ref = FORK if side == 'theirs' else OURS
        subprocess.run(['git', 'checkout', ref, '--', path], capture_output=True)
    subprocess.run(['git', 'add', '--', path])
    decisions[side].append(path)
    log.append(f'{st} {side} {path}')

tmp = os.environ['TEMP']
with open(os.path.join(tmp, 'merge-resolutions.log'), 'w', encoding='utf-8') as fh:
    fh.write('\n'.join(log))
print('resolved theirs(fork):', len(decisions['theirs']))
print('resolved ours(org):   ', len(decisions['ours']))
left = subprocess.run(['git', 'diff', '--name-only', '--diff-filter=U'], capture_output=True,
                      text=True, encoding='utf-8', errors='replace').stdout
left = [l for l in left.split('\n') if l]
print('remaining conflicted:', len(left))
with open(os.path.join(tmp, 'merge-remaining.txt'), 'w', encoding='utf-8') as fh:
    fh.write('\n'.join(left))
