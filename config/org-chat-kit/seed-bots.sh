#!/usr/bin/env bash
# Seed default bots cá»§a tá»• chá»©c vÃ o app ÄANG CHáº Y (hub) â€” tá»± Ä‘á»™ng hoÃ¡ flow UI
# (New bot â†’ fill tá»« bots.yaml â†’ Create) qua CDP, rá»“i infuse souls.
#
#   config/org-chat-kit/seed-bots.sh           # táº¡o hub bots cÃ²n thiáº¿u + infuse
#   config/org-chat-kit/seed-bots.sh --dry     # chá»‰ liá»‡t kÃª sáº½ táº¡o gÃ¬
#
# Bá»‘i cáº£nh: báº­c 1 (Phase 1 chÆ°a cÃ³ first-run seeding). Script thay owner báº¥m
# Create â€” chá»‰ dÃ¹ng trÃªn mÃ¡y/dev cá»§a chÃ­nh mÃ¬nh. Bot mÃ¡y con khÃ´ng seed tá»« Ä‘Ã¢y
# (thuá»™c mÃ¡y con â€” xem INSTALL.md má»¥c B).
set -euo pipefail

KIT="$(cd "$(dirname "$0")" && pwd)"
REPO_ROOT="$(cd "$KIT/../.." && pwd)"
DRY=0
ENV_FLAG=""
while [ $# -gt 0 ]; do
  case "$1" in
    --dry) DRY=1; shift ;;
    --env) ENV_FLAG="$2"; shift 2 ;;
    *) echo "KhÃ´ng hiá»ƒu: $1" >&2; exit 2 ;;
  esac
done

HOST_PAIR=$(python3 - "$KIT/bots.yaml" "$ENV_FLAG" <<'PYX' 2>/dev/null || true
import re, sys
text = open(sys.argv[1], encoding='utf-8').read()
for m in re.finditer(r'^  - name: (\S+)\n\s*container: (\S+)\n\s*host: (\S+)', text, re.M):
    if m.group(1) == sys.argv[2]:
        print(m.group(3)); break
PYX
)
CONTAINER=$(python3 - "$KIT/bots.yaml" "$ENV_FLAG" <<'PYX' 2>/dev/null || true
import re, sys
text = open(sys.argv[1], encoding='utf-8').read()
for m in re.finditer(r'^  - name: (\S+)\n\s*container: (\S+)\n\s*host: (\S+)', text, re.M):
    if m.group(1) == sys.argv[2]:
        print(m.group(2)); break
PYX
)

rows=$(python3 - "$KIT/bots.yaml" "$ENV_FLAG" <<'PYEOF'
import os, re, sys
env = sys.argv[2] if len(sys.argv) > 2 else None
text = open(sys.argv[1], encoding='utf-8').read()
bot_text = text.split('\nbots:', 1)[1]
cur, fields = None, {}
def emit():
    if not cur or not fields.get('purpose'):
        return
    if env and fields.get('machine') == 'every_env':
        print(f"{cur}\t{fields['purpose']}")
    elif not env and fields.get('machine', 'hub') == 'hub':
        print(f"{cur}\t{fields['purpose']}")
for line in bot_text.splitlines():
    m = re.match(r'^  - name: (\S+)', line)
    if m:
        emit(); cur, fields = m.group(1), {}
        continue
    if cur:
        fm = re.match(r'^    (machine|purpose): (.+)$', line)
        if fm: fields[fm.group(1)] = fm.group(2).split('#')[0].strip()
emit()
PYEOF
)

count=$(echo "$rows" | grep -c . || true)
echo "Sáº½ seed $count bot hub tá»« bots.yaml"
[ "$DRY" = 1 ] && { echo "$rows" | column -t -s$'\t'; exit 0; }

if [ -n "$ENV_FLAG" ]; then
  # ENV MODE â€” per-bot process riÃªng (CDP connection tÆ°Æ¡i má»—i bot: pattern Ä‘Ã£
  # chá»©ng minh; loop trong 1 process lÃ m host-select trÆ°á»£t + táº¡o nháº§m hub).
  while IFS=$'\t' read -r name purpose; do
    [ -z "$name" ] && continue
    if docker exec "$CONTAINER" /opt/orca-server/bin/orca-ide bot list 2>/dev/null | grep -q "bot:$name "; then
      echo "SKIP    bot:$name@$ENV_FLAG (Ä‘Ã£ cÃ³)"; continue
    fi
    node "$KIT/seed-one-envbot.cjs" "$name" "$purpose" "$HOST_PAIR" "$CONTAINER"
    node "$KIT/set-bot-fullaccess.cjs" "$name" || true
  done <<< "$rows"
  echo "== Infuse souls =="
  "$KIT/infuse-souls.sh" --env "$ENV_FLAG"
  exit 0
fi

ROWS_FILE="$(mktemp)"; echo "$rows" > "$ROWS_FILE"
NODE_PROG="$(mktemp)"; cat > "$NODE_PROG" <<'NODEEOF'
const { chromium } = require('/Users/mac/Documents/wakii-organization/node_modules/playwright')
const fs = require('fs')
const sleep = ms => new Promise(r => setTimeout(r, ms))
const { execSync } = require('child_process')
const hubHas = name => {
  try {
    const out = execSync('./out/bin/orca-dev bot list', { encoding: 'utf8', timeout: 30000 })
    return out.includes(`bot:${name} `)
  } catch { return false }
}
;(async () => {
  const browser = await chromium.connectOverCDP('http://127.0.0.1:9521')
  const page = browser.contexts()[0].pages().find(p => p.url().includes('localhost'))
  if (!page) { console.error('App chÆ°a lÃªn (CDP khÃ´ng tháº¥y page)'); process.exit(1) }
  const bots = fs.readFileSync(process.argv[2], 'utf8').trim().split('\n').filter(Boolean).map(l => {
    const i = l.indexOf('\t')
    return { name: l.slice(0, i), purpose: l.slice(i + 1) }
  })
  for (const b of bots) {
    if (hubHas(b.name)) { console.log(`SKIP    bot:${b.name} (Ä‘Ã£ cÃ³)`); continue }
    const box = await page.locator('[aria-label="New bot or group"]').first().boundingBox()
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
    await sleep(1000)
    try { await page.getByRole('menuitem', { name: 'New bot', exact: true }).click({ timeout: 3000 }) } catch { continue }
    const dlg = page.locator('[role="dialog"]')
    await dlg.locator('input[placeholder="Name"]').waitFor({ state: 'visible', timeout: 8000 })
    await dlg.locator('input[placeholder="Name"]').fill(b.name)
    await dlg.locator('textarea').fill(b.purpose)
    await sleep(500)
    await dlg.getByRole('button', { name: /^Create/ }).click()
    await sleep(2500)
    if (hubHas(b.name)) {
      console.log(`SEEDED  bot:${b.name}`)
      const { execSync } = require('node:child_process')
      try { execSync(`node ${process.env.SEED_KIT}/set-bot-fullaccess.cjs ${b.name}`, { stdio: 'inherit', timeout: 60000 }) } catch (e) { console.log(`  âš  fullaccess chÆ°a set ${b.name}`) }
    } else console.log(`Lá»–I    bot:${b.name}`)
  }
  await browser.close()
})().catch(e => { console.error(e.message); process.exit(1) })
NODEEOF
SEED_KIT="$KIT" node "$NODE_PROG" "$ROWS_FILE"; rm -f "$ROWS_FILE" "$NODE_PROG"

echo "== Infuse souls =="
if [ -n "$ENV_FLAG" ]; then "$KIT/infuse-souls.sh" --env "$ENV_FLAG"; else "$KIT/infuse-souls.sh"; fi
echo "== Done â€” seed + infuse hub bots =="
