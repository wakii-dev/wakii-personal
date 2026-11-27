import subprocess, sys, os
sys.stdout.reconfigure(encoding='utf-8', errors='replace')
SOURCES = ['wakii-dev-backup-20261127', '36efd0d5', 'HEAD']

status = subprocess.run(['git', 'status', '--porcelain', '-z'], capture_output=True,
                        text=False).stdout.decode('utf-8', errors='replace')
entries = [e for e in status.split('\0') if e]
missing, deleted = [], []
for e in entries:
    st = e[:2]
    path = e[3:]
    if st in ('A ', 'M ', 'AM', 'MM'):
        if not os.path.exists(path):
            missing.append(path)
    elif st == ' D':
        deleted.append(path)
print('staged-but-missing:', len(missing))
print('unstaged-deleted:  ', len(deleted))

def restore_from_sources(path):
    for ref in SOURCES:
        r = subprocess.run(['git', 'cat-file', '-e', f'{ref}:{path}'], capture_output=True)
        if r.returncode == 0:
            subprocess.run(['git', 'checkout', ref, '--', path], capture_output=True)
            return ref
    return None

ok = fail = 0
for path in missing + deleted:
    ref = restore_from_sources(path)
    if ref and os.path.exists(path):
        ok += 1
    else:
        # last resort: restore from index blob
        r2 = subprocess.run(['git', 'checkout-index', '-f', '--', path], capture_output=True)
        if os.path.exists(path):
            ok += 1
        else:
            fail += 1
            print('CANNOT RESTORE:', path[:120].encode('ascii', 'replace').decode())
print('restored:', ok, '| failed:', fail)
