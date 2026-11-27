import subprocess, sys, os
sys.stdout.reconfigure(encoding='utf-8', errors='replace')
FORK = '36efd0d5'
status = subprocess.run(['git', 'status', '--porcelain'], capture_output=True,
                        text=True, encoding='utf-8', errors='replace').stdout
missing = []
for line in status.split('\n'):
    if not line.startswith('A ') and not line.startswith('M '):
        continue
    path = line[3:].strip().strip('"')
    if not os.path.exists(path):
        missing.append((line[:2], path))
print('staged entries missing from disk:', len(missing), flush=True)
restored = 0
for st, path in missing:
    r = subprocess.run(['git', 'cat-file', '-e', f'{FORK}:{path}'], capture_output=True)
    if r.returncode == 0:
        subprocess.run(['git', 'checkout', FORK, '--', path], capture_output=True)
        # checkout may reset the staged content to fork version — fine (same content)
        print('RESTORED:', path[:100])
        restored += 1
    else:
        # try restoring from the index (staged blob) — content is in the index
        r2 = subprocess.run(['git', 'checkout-index', '--', path], capture_output=True, text=True)
        ok = os.path.exists(path)
        print(('RESTORED-FROM-INDEX:' if ok else 'CANNOT RESTORE:'), path[:100])
        restored += 1 if ok else 0
print('restored:', restored)
