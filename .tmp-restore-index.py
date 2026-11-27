import subprocess, sys, os
sys.stdout.reconfigure(encoding='utf-8', errors='replace')
SOURCES = ['wakii-dev-backup-20261127', '36efd0d5', 'HEAD', 'c75457d6219']

idx = [l for l in subprocess.run(['git', 'ls-files'], capture_output=True,
       text=True, encoding='utf-8', errors='replace').stdout.split('\n') if l]
print('index files:', len(idx), flush=True)
missing = [p for p in idx if not os.path.exists(p)]
print('missing from disk:', len(missing), flush=True)
ok = fail = 0
for path in missing:
    done = False
    for ref in SOURCES:
        r = subprocess.run(['git', 'cat-file', '-e', f'{ref}:{path}'], capture_output=True)
        if r.returncode == 0:
            subprocess.run(['git', 'checkout', ref, '--', path], capture_output=True)
            if os.path.exists(path):
                ok += 1
                done = True
                break
    if not done:
        r2 = subprocess.run(['git', 'checkout-index', '-f', '--', path], capture_output=True)
        if os.path.exists(path):
            ok += 1
        else:
            fail += 1
            print('CANNOT RESTORE:', path[:120].encode('ascii', 'replace').decode(), flush=True)
print('restored:', ok, '| failed:', fail, flush=True)
