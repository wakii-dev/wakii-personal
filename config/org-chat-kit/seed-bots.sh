#!/usr/bin/env bash
# Seed default bots của tổ chức vào app ĐANG CHẠY (hub) — tự động hoá flow UI
# (New bot → fill từ bots.yaml → Create) qua CDP, rồi infuse souls.
#
#   config/org-chat-kit/seed-bots.sh           # tạo hub bots còn thiếu + infuse
#   config/org-chat-kit/seed-bots.sh --dry     # chỉ liệt kê sẽ tạo gì
#
# Bối cảnh: bậc 1 (Phase 1 chưa có first-run seeding). Script thay owner bấm
# Create — chỉ dùng trên máy/dev của chính mình. Bot máy con không seed từ đây
# (thuộc máy con — xem INSTALL.md mục B).
set -euo pipefail

KIT="$(cd "$(dirname "$0")" && pwd)"
REPO_ROOT="$(cd "$KIT/../.." && pwd)"
DRY=0
ENV_FLAG=""
while [ $# -gt 0 ]; do
  case "$1" in
    --dry) DRY=1; shift ;;
    --env) ENV_FLAG="$2"; shift 2 ;;
    *) echo "Không hiểu: $1" >&2; exit 2 ;;
  esac
done

if [ -n "$ENV_FLAG" ]; then
  env_row=$(python3 "$KIT/lib/orgkit.py" env "$ENV_FLAG")
  CONTAINER=${env_row%%$'\t'*}
  HOST_PAIR=${env_row##*$'\t'}
fi

rows=$(python3 "$KIT/lib/orgkit.py" bots --machine "$([ -n "$ENV_FLAG" ] && echo env || echo hub)" | cut -f1,2)

count=$(echo "$rows" | grep -c . || true)
echo "Sẽ seed $count bot hub từ bots.yaml"
[ "$DRY" = 1 ] && { echo "$rows" | column -t -s$'\t'; exit 0; }

if [ -n "$ENV_FLAG" ]; then
  # ENV MODE — per-bot process riêng (CDP connection tươi mỗi bot: pattern đã
  # chứng minh; loop trong 1 process làm host-select trượt + tạo nhầm hub).
  while IFS=$'\t' read -r name purpose; do
    [ -z "$name" ] && continue
    if docker exec "$CONTAINER" /opt/orca-server/bin/orca-ide bot list 2>/dev/null | grep -q "bot:$name "; then
      echo "SKIP    bot:$name@$ENV_FLAG (đã có)"; continue
    fi
    node "$KIT/seed-one-envbot.cjs" "$name" "$purpose" "$HOST_PAIR" "$CONTAINER"
    node "$KIT/set-bot-fullaccess.cjs" "$name" || true
  done <<< "$rows"
  echo "== Infuse souls =="
  "$KIT/infuse-souls.sh" --env "$ENV_FLAG"
  exit 0
fi

PLAYWRIGHT_DIR="$REPO_ROOT/node_modules/playwright"
ORCA_DEV="$REPO_ROOT/out/bin/orca-dev"
if [ ! -d "$PLAYWRIGHT_DIR" ]; then
  echo "⚠ Thiếu $PLAYWRIGHT_DIR — chạy pnpm install trước."; exit 1
fi

ROWS_FILE="$(mktemp)"; echo "$rows" > "$ROWS_FILE"
NODE_PROG="$(mktemp)"; cat > "$NODE_PROG" <<'NODEEOF'
const { chromium } = require(process.env.SEED_PLAYWRIGHT)
const fs = require('fs')
const { execSync } = require('child_process')
const sleep = ms => new Promise(r => setTimeout(r, ms))
const hubHas = name => {
  try {
    const out = execSync(`"${process.env.SEED_ORCA_DEV}" bot list`, { encoding: 'utf8', timeout: 30000 })
    return out.includes(`bot:${name} `)
  } catch { return false }
}
;(async () => {
  const cdpPort = process.env.CDP_PORT || '9521'
  const browser = await chromium.connectOverCDP(`http://127.0.0.1:${cdpPort}`)
  const page = browser.contexts()[0].pages().find(p => p.url().includes('localhost') || p.url().startsWith('file://'))
  if (!page) { console.error('App chưa lên (CDP không thấy page)'); process.exit(1) }
  const bots = fs.readFileSync(process.argv[2], 'utf8').trim().split('\n').filter(Boolean).map(l => {
    const i = l.indexOf('\t')
    return { name: l.slice(0, i), purpose: l.slice(i + 1) }
  })
  for (const b of bots) {
    if (hubHas(b.name)) { console.log(`SKIP    bot:${b.name} (đã có)`); continue }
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
      try { execSync(`node ${process.env.SEED_KIT}/set-bot-fullaccess.cjs ${b.name}`, { stdio: 'inherit', timeout: 60000 }) } catch (e) { console.log(`  ⚠ fullaccess chưa set ${b.name}`) }
    } else console.log(`LỖI    bot:${b.name}`)
  }
  await browser.close()
})().catch(e => { console.error(e.message); process.exit(1) })
NODEEOF
SEED_PLAYWRIGHT="$PLAYWRIGHT_DIR" SEED_ORCA_DEV="$ORCA_DEV" SEED_KIT="$KIT" node "$NODE_PROG" "$ROWS_FILE"; rm -f "$ROWS_FILE" "$NODE_PROG"

echo "== Infuse souls =="
if [ -n "$ENV_FLAG" ]; then "$KIT/infuse-souls.sh" --env "$ENV_FLAG"; else "$KIT/infuse-souls.sh"; fi
echo "== Done — seed + infuse hub bots =="
