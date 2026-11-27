import subprocess, sys, re, os
sys.stdout.reconfigure(encoding='utf-8', errors='replace')
FORK = 'wakii-dev-backup-20261127'
ORG = 'baa3d7bc9fb'
ROOT = 'C:/Users/hoivk/Documents/wakii'
TMP = os.environ['TEMP']

log = open(os.path.join(TMP, 'wakii-merge-assets8.log'), encoding='utf-8', errors='replace').read()

lines = []
for raw in log.split('\n'):
    raw = raw.strip()
    if raw.startswith('"') and raw.endswith('"'):
        raw = raw[1:-1]
    if 'error TS' in raw:
        lines.append(raw)
print('error lines:', len(lines), flush=True)

actions = []
for l in lines:
    m = re.match(r'([^\s(]+\.(?:ts|tsx))\((\d+),\d+\): error (TS\d+): (.*)', l)
    if not m:
        continue
    f, ln, code, msg = m.groups()
    f = f.replace('\\', '/')
    if code == 'TS2305':
        mm = re.search(r"Module ['\"]([^'\"]+)['\"] has no exported member '(\w+)'", msg)
        if mm:
            actions.append(('module', f, mm.group(1), mm.group(2)))
    elif code == 'TS2724':
        mm = re.search(r'"\'([^\']+)\'" has no exported member named \'(\w+)\'', msg)
        if mm:
            actions.append(('module', f, mm.group(1), mm.group(2)))
        else:
            mm = re.search(r"'([^']+)' has no exported member named '(\w+)'", msg)
            if mm:
                actions.append(('module', f, mm.group(1), mm.group(2)))
    elif code == 'TS2339':
        mm = re.search(r"Property '(\w+)' does not exist on type '(\w+)", msg)
        if mm:
            actions.append(('property', f, mm.group(2), mm.group(1)))

from collections import Counter
print('actionable:', len(actions), flush=True)
kinds = Counter(k for k, *_ in actions)
print(kinds, flush=True)

def show(ref, path):
    r = subprocess.run(['git', 'show', f'{ref}:{path}'], capture_output=True, text=True,
                       encoding='utf-8', errors='replace')
    return r.stdout if r.returncode == 0 else None

def resolve_spec(importer, spec):
    imp_dir = os.path.dirname(importer)
    base = os.path.normpath(os.path.join(imp_dir, spec)).replace('\\', '/')
    for c in (base, base + '.ts', base + '.tsx', base + '/index.ts', base + '/index.tsx'):
        if os.path.exists(c.replace('/', os.sep)) or show('HEAD', c):
            return c
    return None

fixed = set()
skipped = []
for kind, importer, target_or_type, symbol in actions:
    if kind == 'module':
        target = resolve_spec(importer, target_or_type)
        if not target:
            skipped.append(('module-target-missing', importer, symbol)); continue
        cur = open(target, encoding='utf-8', errors='replace').read() if os.path.exists(target) else ''
        if symbol in cur:
            continue
        fk = show(FORK, target)
        og = show(ORG, target)
        if fk and symbol in fk and fk != cur:
            subprocess.run(['git', 'checkout', FORK, '--', target.replace('/', os.sep)], capture_output=True)
            fixed.add(target); print('RESTORE FORK:', target, '(', symbol, ')', flush=True)
        elif og and symbol in og and og != cur:
            subprocess.run(['git', 'checkout', ORG, '--', target.replace('/', os.sep)], capture_output=True)
            fixed.add(target); print('TAKE ORG:', target, '(', symbol, ')', flush=True)
        else:
            skipped.append(('module-no-side-has', target, symbol))
    elif kind == 'property':
        # find the file declaring the type
        r = subprocess.run(['git', 'grep', '-ln', f'(type|interface) {target_or_type}\\b'.replace('(type|interface)', '(export type|export interface)'), '--', 'src/shared', 'src/main'],
                           capture_output=True, text=True, encoding='utf-8', errors='replace')
        decl_files = [l for l in r.stdout.split('\n') if l.strip()]
        if not decl_files:
            skipped.append(('type-decl-not-found', target_or_type, symbol)); continue
        fixed_any = False
        for df in decl_files[:2]:
            df = df.strip()
            fk = show(FORK, df)
            og = show(ORG, df)
            cur_df = open(df.replace('/', os.sep), encoding='utf-8', errors='replace').read() if os.path.exists(df.replace('/', os.sep)) else ''
            has_cur = symbol in cur_df
            fk_has = fk and re.search(rf'\b{symbol}\b', fk)
            og_has = og and re.search(rf'\b{symbol}\b', og)
            if fk_has and fk != cur_df:
                subprocess.run(['git', 'checkout', FORK, '--', df.replace('/', os.sep)], capture_output=True)
                fixed.add(df); fixed_any = True
                print('RESTORE FORK (type):', df, '(', target_or_type, '.', symbol, ')', flush=True)
                break
            elif og_has and og != cur_df:
                subprocess.run(['git', 'checkout', ORG, '--', df.replace('/', os.sep)], capture_output=True)
                fixed.add(df); fixed_any = True
                print('TAKE ORG (type):', df, '(', target_or_type, '.', symbol, ')', flush=True)
                break
        if not fixed_any:
            skipped.append(('type-no-side-has', target_or_type, symbol))

print('files fixed:', len(fixed), flush=True)
if skipped:
    with open(os.path.join(TMP, 'merge-skipped.txt'), 'w', encoding='utf-8') as fh:
        for s in skipped:
            fh.write(str(s) + '\n')
    print('skipped (manual):', len(skipped), flush=True)
