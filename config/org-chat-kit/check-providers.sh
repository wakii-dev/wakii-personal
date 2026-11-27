#!/usr/bin/env bash
# Check provider khả dụng trên MỌI máy của tổ chức + resolve tương thích per-bot.
#
#   config/org-chat-kit/check-providers.sh          # full check + resolve
#   config/org-chat-kit/check-providers.sh --hub    # chỉ máy hub
#
# Exit 0 = mọi bot có ≥1 provider (READY/DEGRADED) · exit 1 = có bot BLOCKED.
set -euo pipefail

KIT="$(cd "$(dirname "$0")" && pwd)"
ONLY_HUB=0
[ "${1:-}" = "--hub" ] && ONLY_HUB=1

hub_check() { # provider → "ok:version" | "no"
  python3 - "$1" <<'PYEOF'
import shutil, subprocess, sys
name = sys.argv[1]
if shutil.which(name) is None:
    print('no')
else:
    try:
        v = subprocess.run([name, '--version'], capture_output=True, text=True, timeout=15)
        ver = (v.stdout or v.stderr).strip().splitlines()[0][:40] if (v.stdout or v.stderr) else 'ok'
    except Exception:
        ver = 'ok'
    print(f'ok:{ver}')
PYEOF
}

env_check() { # container provider → "ok" | "no"
  docker exec "$1" sh -c "command -v $2 >/dev/null 2>&1" 2>/dev/null && echo ok || echo no
}

main() {
  python3 - "$KIT" "$ONLY_HUB" <<'PYEOF'
import re, shutil, subprocess, sys, pathlib
if hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8')
kit = pathlib.Path(sys.argv[1])
only_hub = sys.argv[2] == '1'
text = (kit / 'bots.yaml').read_text(encoding='utf-8')

providers = []
mb = re.search(r'^providers:\n((?:  \w+:.*\n)+)', text, re.M)
if mb:
    providers = re.findall(r'^  (\w+):', mb.group(1), re.M)

pairs = re.findall(r'^  - name: (\S+)\n\s*container: (\S+)', text, re.M)
CONTAINER = {n: c.split('#')[0].strip() for n, c in pairs}
envs = [n for n, _ in pairs]

bot_text = text.split('\nbots:', 1)[1] if '\nbots:' in text else ''
bots, cur = [], None
for line in bot_text.splitlines():
    m = re.match(r'^  - name: (\S+)', line)
    if m: cur = {'name': m.group(1)}; bots.append(cur); continue
    if cur is None: continue
    m = re.match(r'^    (machine|agent): (.+)$', line)
    if m: cur[m.group(1)] = m.group(2).split('#')[0].strip()

def which_hub(name): return shutil.which(name) is not None
def which_env(container, name):
    try:
        r = subprocess.run(['docker', 'exec', container, 'sh', '-c', f'command -v {name}'],
                           capture_output=True, text=True, timeout=15)
        return bool(r.stdout.strip())
    except Exception:
        return False

print('== Provider theo máy ==')
avail = {'hub': {p for p in providers if which_hub(p)}}
print(f"  hub: {', '.join(sorted(avail['hub'])) or 'KHÔNG CÓ'}")
if not only_hub:
    for e in envs:
        c = CONTAINER.get(e)
        if c is None:
            print(f'  {e}: (không biết container — thêm vào CONTAINER map)'); avail[e] = set(); continue
        have = {p for p in providers if which_env(c, p)}
        avail[e] = have
        print(f"  {e} ({c}): {', '.join(sorted(have)) or 'KHÔNG CÓ agent CLI — Phase 2: orcad session hoặc cài CLI vào image'}")

print()
print('== Resolve per-bot (fallback list × máy) ==')
blocked = 0
for b in bots:
    name = b['name']; machine = b.get('machine', 'hub')
    agents = [a.strip() for a in re.findall(r'[\w-]+', b.get('agent', 'claude'))]
    if machine == 'every_env':
        if only_hub:
            print(f'  {name:16s} (bot máy con — dùng check đầy đủ, không --hub)')
            continue
        targets = envs
    else:
        targets = ['hub']
    for t in targets:
        have = avail.get(t, set())
        resolved = next((a for a in agents if a in have), None)
        if resolved:
            tag = 'READY' if resolved == agents[0] else f'DEGRADED→{resolved}'
            print(f'  {name:16s} {t:9s} → {resolved} [{tag}]')
        else:
            blocked += 1
            print(f'  {name:16s} {t:9s} → ⚠ BLOCKED (không có {[a for a in agents]} trên máy)')

print()
if blocked:
    print(f'VERDICT: {blocked} bot BLOCKED — cài thêm provider (npm i -g ...) hoặc bổ sung registry.')
    sys.exit(1)
print('VERDICT: OK — mọi bot có provider (READY hoặc DEGRADED theo fallback).')
PYEOF
}

main
