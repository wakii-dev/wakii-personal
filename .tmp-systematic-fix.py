import subprocess, sys, re, os
sys.stdout.reconfigure(encoding='utf-8', errors='replace')
FORK = 'wakii-dev-backup-20261127'
ORG = 'baa3d7bc9fb'
ROOT = 'C:/Users/hoivk/Documents/wakii'
TMP = os.environ['TEMP']

log = open(os.path.join(TMP, 'wakii-merge-assets8.log'), encoding='utf-8', errors='replace').read()
log = re.sub(r'\x1b\[[0-9;]*m', '', log)
errs = re.findall(r'([^\s(]+\.(?:ts|tsx))\((\d+),\d+\): error (TS2305|TS2307|TS2724): Module [^"\']*["\']([^"\']+)["\'](?: has no exported member (\w+))?', log)
print('module errors:', len(errs), flush=True)

def show(ref, path):
    r = subprocess.run(['git', 'show', f'{ref}:{path}'], capture_output=True, text=True,
                       encoding='utf-8', errors='replace')
    return r.stdout if r.returncode == 0 else None

fixed_files = set()
pending = []
for importer, line, code, spec, symbol in errs:
    symbol = symbol or ''
    importer_path = importer.replace('\\', '/')
    imp_dir = os.path.dirname(importer_path)
    # resolve relative specifier
    if spec.startswith('.'):
        base = os.path.normpath(os.path.join(imp_dir, spec)).replace('\\', '/')
        cands = [base, base + '.ts', base + '.tsx', base + '/index.ts', base + '/index.tsx']
    else:
        pending.append((importer_path, spec, symbol, 'absolute/alias import'))
        continue
    target = next((c for c in cands if os.path.exists(c) or show('HEAD', c)), None)
    if not target:
        pending.append((importer_path, spec, symbol, 'target file missing'))
        continue
    fork_txt = show(FORK, target)
    org_txt = show(ORG, target)
    has_fork = fork_txt is not None and symbol in fork_txt
    has_org = org_txt is not None and symbol in org_txt
    if has_fork and not os.path.exists(target.replace('/', os.sep)):
        pass
    if has_fork and symbol not in (open(target, encoding='utf-8', errors='replace').read() if os.path.exists(target) else ''):
        subprocess.run(['git', 'checkout', FORK, '--', target], capture_output=True)
        fixed_files.add(target)
        print('RESTORE FORK:', target, '(needed:', symbol + ')', flush=True)
    elif has_org and not has_fork and symbol not in (open(target, encoding='utf-8', errors='replace').read() if os.path.exists(target) else ''):
        # org has it, fork doesn't — take ORG version (org evolution owns this symbol)
        subprocess.run(['git', 'checkout', ORG, '--', target], capture_output=True)
        fixed_files.add(target)
        print('TAKE ORG:', target, '(needed:', symbol + ')', flush=True)
    elif has_fork:
        print('already has:', symbol, 'in', target, flush=True)

print('files fixed:', len(fixed_files), flush=True)
if pending:
    with open(os.path.join(TMP, 'merge-pending.txt'), 'w', encoding='utf-8') as fh:
        for p in pending:
            fh.write(str(p) + '\n')
    print('pending manual:', len(pending))
