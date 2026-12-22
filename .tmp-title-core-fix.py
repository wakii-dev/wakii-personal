import subprocess, io, sys
sys.stdout.reconfigure(encoding='utf-8', errors='replace')
p = 'src/shared/agent-status/title/agent-title-core.ts'

def show(ref):
    r = subprocess.run(['git', 'show', f'{ref}:{p}'], capture_output=True, text=True,
                       encoding='utf-8', errors='replace')
    return r.stdout if r.returncode == 0 else ''

fork_full = show('wakii-dev-backup-20261127')
org_full = show('baa3d7bc9fb')

# fork functions block: from 'const GEMINI_IDENTITY_FRAME_RE' to end of computeIsGeminiTerminalTitle
fl = fork_full.split('\n')
i1 = next(i for i, l in enumerate(fl) if 'GEMINI_IDENTITY_FRAME_RE =' in l)
# computeIsGeminiTerminalTitle ends at the line '}' following its 'return titleHasAgentName(title, 'gemini')'
i2 = next(i for i, l in enumerate(fl) if i > i1 and l.strip() == 'return titleHasAgentName(title, ' + chr(39) + 'gemini' + chr(39) + ')')
i3 = i2 + 1
assert fl[i3].strip() == '}', repr(fl[i3])
fork_block = '\n'.join(fl[i1:i3 + 1])
print('fork block lines:', len(fork_block.split('\n')))

# org function: leadingGeminiGlyphStatus from 'export function leadingGeminiGlyphStatus' to its closing '}'
ol = org_full.split('\n')
o1 = next(i for i, l in enumerate(ol) if 'export function leadingGeminiGlyphStatus' in l)
o2 = next(i for i in range(o1, len(ol)) if ol[i].strip() == '}')
org_block = '\n'.join(ol[o1:o2 + 1])
print('org block lines:', len(org_block.split('\n')))

# current conflicted file: replace lines 56..110 (the whole conflicted region incl markers)
cur = io.open(p, encoding='utf-8', newline='').read()
cl = cur.split('\n')
c_start = next(i for i, l in enumerate(cl) if l.strip() == '<<<<<<< wakii')
c_end = max(i for i, l in enumerate(cl) if l.strip().startswith('>>>>>>> org'))
merged_region = fork_block.split('\n') + ['', ''] + org_block.split('\n')
out = cl[:c_start] + merged_region + cl[c_end + 1:]
io.open(p, 'w', encoding='utf-8', newline='').write('\n'.join(out))
print('region replaced:', c_end + 1 - c_start, '->', len(merged_region), 'lines')
