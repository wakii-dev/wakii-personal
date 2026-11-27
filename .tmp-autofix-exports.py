import subprocess, sys, re, os
sys.stdout.reconfigure(encoding='utf-8', errors='replace')
FORK = 'wakii-dev-backup-20261127'
GEN = ['corepack', 'pnpm@12.14.0', '--pm-on-fail=ignore', 'run', 'generate:rpc-params-catalog']

def sh(args):
    return subprocess.run(' '.join(args), shell=True, capture_output=True, text=True, encoding='utf-8', errors='replace')

restored = set()
for iteration in range(12):
    r = sh(['corepack', 'pnpm@12.14.0', '--pm-on-fail=ignore', 'run', 'generate:rpc-params-catalog'])
    combined = r.stdout + r.stderr
    hits = re.findall(r'No matching export in "([^"]+)" for import "(\w+)"', combined)
    if not hits:
        print('ITERATION', iteration, ': CLEAN — catalog generation passed', flush=True)
        break
    print('ITERATION', iteration, ':', len(hits), 'missing exports', flush=True)
    progress = False
    for target_file, symbol in sorted(set(hits)):
        if target_file in restored:
            # already restored from backup this session but still failing — symbol absent in backup too
            continue
        bk = sh(['git', 'show', f'{FORK}:{target_file}']).stdout
        if bk and re.search(rf'export (?:async )?(?:function|const|type|class)\s+{symbol}\b', bk):
            sh(['git', 'checkout', FORK, '--', target_file])
            restored.add(target_file)
            print('  RESTORED:', target_file, '(for', symbol + ')', flush=True)
            progress = True
        else:
            print('  BACKUP LACKS SYMBOL:', symbol, 'in', target_file, flush=True)
    if not progress:
        print('NO PROGRESS POSSIBLE — remaining errors need manual fixes', flush=True)
        # dump remaining for manual handling
        with open(os.path.join(os.environ['TEMP'], 'catalog-remaining.txt'), 'w', encoding='utf-8') as fh:
            for t, s in sorted(set(hits)):
                fh.write(f'{t}: {s}\n')
        break
