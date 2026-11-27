#!/usr/bin/env bash
# Bootstrap roster org-chat-kit theo ÄÃšNG cÆ¡ cháº¿ bot runtime:
# `bot create --offer` chá»‰ cháº¡y Ä‘Æ°á»£c Tá»ª CHAT cá»§a má»™t bot Ä‘Ã£ tá»“n táº¡i (bot Ä‘á» xuáº¥t
# bot, owner báº¥m Create â€” khÃ´ng táº¡o ngáº§m). Váº­y luá»“ng dá»±ng lÃ :
#
#   1. Owner táº¡o bot CAPTAIN duy nháº¥t báº±ng tay trong app (paste purpose bÃªn dÆ°á»›i)
#   2. infuse-souls.sh náº¡p soul captain
#   3. Captain (cÃ³ soul + bots.yaml trong kit) tá»± offer 20 bot cÃ²n láº¡i
#      tá»« chat cá»§a nÃ³ â€” owner báº¥m Create tá»«ng card
#   4. infuse-souls.sh náº¡p soul cho cÃ¡c bot Ä‘Ã£ accept
#
# Script nÃ y: probe provider + in bootstrap card captain + hÆ°á»›ng dáº«n.
#   setup-bots.sh --probe   # chá»‰ xem provider nÃ o cÃ i trÃªn mÃ¡y
set -euo pipefail

KIT="$(cd "$(dirname "$0")" && pwd)"
REPO_ROOT="$(cd "$KIT/../.." && pwd)"
ORCA_DEV="$REPO_ROOT/out/bin/orca-dev"

if [ "${1:-}" = "--probe" ]; then PROBE_ONLY=1; else PROBE_ONLY=0; fi

probe_providers() {
  echo "== Provider kháº£ dá»¥ng trÃªn mÃ¡y nÃ y =="
  python3 - "$KIT/bots.yaml" <<'PYEOF'
import re, shutil, sys
text = open(sys.argv[1], encoding='utf-8').read()
block = re.search(r'^providers:\n((?:  \w+:.*\n)+)', text, re.M)
found = []
if block:
    for m in re.finditer(r'^  (\w+):\s*\{\s*probe:\s*([^,}]+)', block.group(1), re.M):
        found.append((m.group(1), shutil.which(m.group(1)) is not None))
for name, ok in found:
    print(f"  {'OK ' if ok else 'â€”  '} {name}")
avail = [n for n, ok in found if ok]
print(f"  â†’ cÃ³: {', '.join(avail) if avail else 'KHÃ”NG provider nÃ o trong registry'}")
PYEOF
}

probe_providers
[ "$PROBE_ONLY" = 1 ] && exit 0

if [ ! -x "$ORCA_DEV" ]; then
  echo "âš  Wrapper $ORCA_DEV chÆ°a cÃ³ â€” cháº¡y pnpm dev hoáº·c pnpm run build:cli trÆ°á»›c."
fi

cat <<'EOF'

== BOOTSTRAP CAPTAIN (bÆ°á»›c 1 â€” lÃ m tay 1 láº§n trong app) ==

Má»Ÿ app â†’ táº¡o bot má»›i vá»›i:

  Name:     captain
  Purpose:  Äiá»u phá»‘i tá»• chá»©c â€” nháº­n lá»‡nh owner, dispatch Ä‘Ãºng vai theo playbooks,
            verify-first, digest má»—i sÃ¡ng, khÃ´ng code repo dá»± Ã¡n
  Watches:  mentions trong HQ/project room Â· ticket má»›i Â· result events Â· spending vÆ°á»£t ngÆ°á»¡ng
  Does:     chá»n playbook WF1-8 Â· dispatch 3 báº±ng chá»©ng Â· duyá»‡t [PLAN] Â· verify DoD tháº­t
  Reports:  captain digest sÃ¡ng Â· room offers Â· cáº£nh bÃ¡o spending

Sau Ä‘Ã³ (bÆ°á»›c 2):  config/org-chat-kit/infuse-souls.sh          # náº¡p soul captain

BÆ°á»›c 3 â€” trong chat captain, yÃªu cáº§u:
  "Náº¡p config/org-chat-kit/bots.yaml rá»“i offer Ä‘á»§ roster cÃ²n láº¡i
   (hub + docker-1 + docker-2), má»—i bot má»™t offer card theo Ä‘Ãºng purpose/watches
   trong file. TÃ´i sáº½ báº¥m Create tá»«ng cÃ¡i."

BÆ°á»›c 4:  config/org-chat-kit/infuse-souls.sh                  # náº¡p soul hub Ä‘Ã£ accept
         config/org-chat-kit/infuse-souls.sh --env docker-1
         config/org-chat-kit/infuse-souls.sh --env docker-2

Container map mÃ¡y con: Ä‘á»c `environments:` trong bots.yaml (khÃ´ng hardcode).
MÃ¡y con (docker): bots á»Ÿ container Ä‘Æ°á»£c táº¡o khi captain dispatch láº§n Ä‘áº§u qua
federation (Phase 2) â€” infuse-souls --env sáºµn sÃ ng nháº­n.

EOF
echo "Bootstrap card á»Ÿ trÃªn. Provider Æ°u tiÃªn má»—i bot: xem 'agent:' trong bots.yaml."
