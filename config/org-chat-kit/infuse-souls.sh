#!/usr/bin/env bash
# Nạp/upgrade SOUL bot theo VERSION APP.
#
#   infuse-souls.sh                  # hub: nạp bot mới + UPGRADE bot stale
#   infuse-souls.sh --check          # chỉ báo cáo: MISSING/CURRENT/STALE, exit 1 nếu stale
#   infuse-souls.sh --env docker-1   # máy con (docker exec)
#   infuse-souls.sh --force          # đè cả khi cùng version (backup .kit-bak trước)
#
# Version kit = version app (package.json) + git short sha — stamp vào header SOUL.
# Cùng version → SKIP (no-op nhanh) · khác version → backup .kit-bak.<cũ> rồi ghi mới.
# MEMORY.md không bao giờ đè. Bot chưa accept offer → PENDING.
set -euo pipefail

KIT="$(cd "$(dirname "$0")" && pwd)"
REPO_ROOT="$(cd "$KIT/../.." && pwd)"
agent_file() { # $1 = "<name>.md" → đường dẫn SOUL nguồn (kit đóng gói → .claude/agents)
  if [ -f "$KIT/agents/$1" ]; then echo "$KIT/agents/$1"
  else echo "$REPO_ROOT/.claude/agents/$1"; fi
}
ENV_FLAG=""
CHECK_ONLY=0
FORCE=0
while [ $# -gt 0 ]; do
  case "$1" in
    --env) ENV_FLAG="$2"; shift 2 ;;
    --check) CHECK_ONLY=1; shift ;;
    --force) FORCE=1; shift ;;
    *) echo "Không hiểu: $1" >&2; exit 2 ;;
  esac
done

KIT_VERSION="$(python3 - "$REPO_ROOT" <<'PYEOF'
import json, subprocess, sys, pathlib
root = pathlib.Path(sys.argv[1])
v = json.load(open(root / 'package.json')).get('version', '0.0.0')
try:
    sha = subprocess.run(['git', '-C', str(root), 'rev-parse', '--short', 'HEAD'],
                         capture_output=True, text=True, timeout=10).stdout.strip()
except Exception:
    sha = 'nogit'
print(f"{v}+{sha}")
PYEOF
)"
export KIT_VERSION

transform() { # $1 = agent file path → stdout: SOUL.md (stamp version ở header)
  python3 - "$KIT" "$1" <<'PYEOF'
import sys, re, pathlib, os
kit = pathlib.Path(sys.argv[1])
raw = open(sys.argv[2], encoding='utf-8').read()
m = re.match(r'^---\n(.*?)\n---\n(.*)$', raw, re.S)
fm_text, body = (m.group(1), m.group(2)) if m else ('', raw)
name = next((l.split(':',1)[1].strip() for l in fm_text.splitlines()
             if l.startswith('name:')), 'bot')
skills, cur = [], False
for l in fm_text.splitlines():
    if re.match(r'^skills:\s*$', l): cur = True; continue
    if cur and re.match(r'^\w+:', l): cur = False
    im = re.match(r'^\s+-\s+"?([^"#]+?)"?\s*$', l)
    if cur and im: skills.append(im.group(1).strip())

yaml_text = (kit / 'bots.yaml').read_text()
mb = re.search(rf'^  - name: {re.escape(name)}\n((?:    \w+:.*\n)+)', yaml_text, re.M)
purpose = ''
if mb:
    mp = re.search(r'^    purpose: (.+)$', mb.group(1), re.M)
    if mp: purpose = mp.group(1).split('#')[0].strip()

ver = os.environ.get('KIT_VERSION', '?')
print(f'# {name} — {purpose or "bot của tổ chức (org-chat-kit)"}')
print()
print(f'> Soul source: `{sys.argv[2]}` · kit-version: `{ver}`')
print('> (version app + git sha). `infuse-souls.sh` upgrade khi version đổi —')
print('> backup .kit-bak.<cũ>; chỉnh trực tiếp được nhưng upgrade sẽ đè.')
print()
print('## How I work')
print()
print(body.rstrip())
if skills:
    print()
    print('## Skills (nạp theo ROUTING.md)')
    for s in skills:
        print(f'- {s}')
PYEOF
}

read_stamp() { # in ra kit-version trong SOUL hiện có (hoặc rỗng)
  grep -o 'kit-version: `[^`]*`' "$1" 2>/dev/null | head -1 | sed 's/.*`\(.*\)`.*/\1/' || true
}

infuse_hub() { # $1=name $2=slug
  local dir="$HOME/.orca/bots/$2"
  local dest="$dir/SOUL.md"
  local cur=""
  if [ ! -d "$dir" ]; then [ "$CHECK_ONLY" = 1 ] && echo "MISSING  bot:$1 (chưa accept offer)" || echo "PENDING  bot:$1 (chưa accept offer)"; return; fi
  if [ -f "$dest" ]; then
    cur=$(read_stamp "$dest")
    if [ -n "$cur" ] && [ "$cur" = "$KIT_VERSION" ] && [ "$FORCE" = 0 ]; then
      echo "CURRENT  bot:$1 ($cur)"; return; fi
    if [ "$CHECK_ONLY" = 1 ]; then echo "STALE    bot:$1 (đang $cur → $KIT_VERSION)"; return; fi
    cp "$dest" "$dest.kit-bak.${cur:-unknown}"
  elif [ "$CHECK_ONLY" = 1 ]; then echo "MISSING  bot:$1 (chưa có SOUL)"; return; fi
  transform "$(agent_file "$1.md")" > "$dest"
  if [ ! -f "$dir/MEMORY.md" ]; then printf 'Soul nạp từ org-chat-kit %s.\nKit: config/org-chat-kit/ trong repo wakii-organization (bots.yaml = roster, ROUTING.md, skills).\nSpec tổ chức: docs/superpowers/specs/2026-11-26-org-chat-design.md.\n' "$KIT_VERSION" > "$dir/MEMORY.md"; fi
  if [ -n "$cur" ]; then echo "UPGRADED bot:$1 ($cur → $KIT_VERSION)"
  else echo "INFUSED  bot:$1 → $dest ($KIT_VERSION)"; fi
}

infuse_env() { # $1=name $2=slug $3=container
  local dir="/home/orca/.orca/bots/$2"
  if ! docker exec "$3" test -d "$dir" 2>/dev/null; then
    [ "$CHECK_ONLY" = 1 ] && echo "MISSING  bot:$1@$ENV_FLAG" || echo "PENDING  bot:$1@$ENV_FLAG (chưa accept offer trên $3)"; return; fi
  local cur
  cur=$(docker exec "$3" sh -c "grep -o 'kit-version: \`[^\`]*\`' $dir/SOUL.md 2>/dev/null | head -1 | sed 's/.*\`\(.*\)\`.*/\1/'")
  if [ -n "$cur" ] && [ "$cur" = "$KIT_VERSION" ] && [ "$FORCE" = 0 ]; then
    echo "CURRENT  bot:$1@$ENV_FLAG ($cur)"; return; fi
  if [ "$CHECK_ONLY" = 1 ]; then echo "STALE    bot:$1@$ENV_FLAG (đang ${cur:-không stamp} → $KIT_VERSION)"; return; fi
  docker exec "$3" sh -c "cp $dir/SOUL.md $dir/SOUL.md.kit-bak.${cur:-unknown} 2>/dev/null || true"
  transform "$(agent_file "$1.md")" | docker exec -i "$3" sh -c "cat > $dir/SOUL.md"
  docker exec "$3" sh -c "[ -f $dir/MEMORY.md ] || printf 'Soul nạp từ org-chat-kit %s.\\nKit: config/org-chat-kit/ trong repo wakii-organization.\\n' '$KIT_VERSION' > $dir/MEMORY.md"
  if [ -n "$cur" ]; then echo "UPGRADED bot:$1@$ENV_FLAG ($cur → $KIT_VERSION)"
  else echo "INFUSED  bot:$1@$ENV_FLAG ($KIT_VERSION)"; fi
}

rows=$(SETUP_BOTS_MACHINE=$([ -n "$ENV_FLAG" ] && echo env || echo hub) python3 - "$KIT/bots.yaml" <<'PYEOF'
import sys, re, os
text = open(sys.argv[1], encoding='utf-8').read()
bots, cur = [], None
for line in text.splitlines():
    m = re.match(r'^  - name: (\S+)', line)
    if m: cur = {'name': m.group(1)}; bots.append(cur); continue
    if cur is None: continue
    m = re.match(r'^    machine: (.+)$', line)
    if m: cur['machine'] = m.group(1).split('#')[0].strip()
flt = os.environ['SETUP_BOTS_MACHINE']
for b in bots:
    if (flt=='env' and b.get('machine')=='every_env') or (flt=='hub' and b.get('machine')=='hub'):
        print(b['name'])
PYEOF
)

if [ -n "$ENV_FLAG" ]; then
container=$(python3 - "$KIT/bots.yaml" "$ENV_FLAG" <<'PYX'
import re, sys
text = open(sys.argv[1], encoding='utf-8').read()
for m in re.finditer(r'^  - name: (\S+)\n    container: (\S+)', text, re.M):
    if m.group(1) == sys.argv[2]:
        print(m.group(2).split('#')[0].strip()); break
PYX
)
[ -z "$container" ] && { echo "Không tìm env '$ENV_FLAG' trong bots.yaml"; exit 2; }
fi
stale=0
while read -r name; do
  [ -z "$name" ] && continue
  out=$(if [ -n "$ENV_FLAG" ]; then infuse_env "$name" "$name" "$container"; else infuse_hub "$name" "$name"; fi)
  echo "$out"
  echo "$out" | grep -q "^STALE" && stale=$((stale+1))
done <<< "$rows"

if [ "$CHECK_ONLY" = 1 ]; then
  echo "Kit version: $KIT_VERSION"
  [ "$stale" -gt 0 ] && { echo "CHECK: $stale bot STALE — chạy infuse-souls.sh để upgrade"; exit 1; }
  echo "CHECK: không bot nào stale."
fi
