import io, re, sys
sys.stdout.reconfigure(encoding='utf-8', errors='replace')

MOVE_IDS = ["terminal.focusNextPane", "terminal.focusPreviousPane", "terminal.equalizePaneSizes"]

p3 = 'src/shared/keybindings/definitions-core-3.ts'
s3 = io.open(p3, encoding='utf-8', newline='').read()
lines = s3.split('\n')

# locate blocks: a block starts at a line '  {' whose next line has id: '<...>'
blocks = []  # (start_idx, end_idx_inclusive)
cur = None
for i, l in enumerate(lines):
    if l.strip() == '{':
        cur = i
    elif cur is not None and re.match(r"\s+id:\s+'([^']+)'", l):
        blocks.append((cur, None, re.match(r"\s+id:\s+'([^']+)'", l).group(1)))
        cur = None
# block end = line before next block start or before closing ']'
close_idx = max(i for i, l in enumerate(lines) if l.strip() == ']')
for j, (start, _, bid) in enumerate(blocks):
    nxt = blocks[j + 1][0] if j + 1 < len(blocks) else close_idx
    blocks[j] = (start, nxt - 1, bid)

# verify last block ends with '}' (no comma) since it's the array tail
last = blocks[-1]
assert lines[last[1]].strip() == '}', repr(lines[last[1]])

to_move = [b for b in blocks if b[2] in MOVE_IDS]
assert len(to_move) == 3, [b[2] for b in to_move]
start_move = to_move[0][0]

# core-3: everything before start_move + closing ']'
# the block before to_move[0] ends with '},' -> change to '}'
prev_end = to_move[0][0] - 1
assert lines[prev_end].strip() == '},', repr(lines[prev_end])
lines[prev_end] = lines[prev_end][:-1]  # '},' -> '}'
new3 = lines[:prev_end + 1] + [']']
io.open(p3, 'w', encoding='utf-8', newline='').write('\n'.join(new3))
print('core-3 lines:', len(new3))

# moved text: the 3 blocks joined, last one gets trailing ',' (it had none as array tail)
moved_lines = []
for j, (start, end, bid) in enumerate(to_move):
    blk = lines[start:end + 1][:]
    if j < len(to_move) - 1:
        assert blk[-1].strip() == '},', repr(blk[-1])
    moved_lines.extend(blk)
# last moved block: currently ends '}' (was array tail) -> needs ',' inside core-4
assert moved_lines[-1].strip() == '}'
moved_lines[-1] = moved_lines[-1] + ','

p4 = 'src/shared/keybindings/definitions-core-4.ts'
s4 = io.open(p4, encoding='utf-8', newline='').read()
lines4 = s4.split('\n')
close4 = max(i for i, l in enumerate(lines4) if l.strip() == ']')
prev4 = close4 - 1
assert lines4[prev4].strip() in ('},', '}'), repr(lines4[prev4])
if lines4[prev4].strip() == '}':
    lines4[prev4] = lines4[prev4] + ','
out4 = lines4[:close4] + moved_lines + lines4[close4:]
io.open(p4, 'w', encoding='utf-8', newline='').write('\n'.join(out4))
print('core-4 lines:', len(out4))
print('moved ids:', MOVE_IDS)
