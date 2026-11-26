#!/usr/bin/env bash
# Bootstrap roster org-chat-kit theo ĐÚNG cơ chế bot runtime:
# `bot create --offer` chỉ chạy được TỪ CHAT của một bot đã tồn tại (bot đề xuất
# bot, owner bấm Create — không tạo ngầm). Vậy luồng dựng là:
#
#   1. Owner tạo bot CAPTAIN duy nhất bằng tay trong app (paste purpose bên dưới)
#   2. infuse-souls.sh nạp soul captain
#   3. Captain (có soul + bots.yaml trong kit) tự offer 20 bot còn lại
#      từ chat của nó — owner bấm Create từng card
#   4. infuse-souls.sh nạp soul cho các bot đã accept
#
# Script này: probe provider + in bootstrap card captain + hướng dẫn.
#   setup-bots.sh --probe   # chỉ xem provider nào cài trên máy
set -euo pipefail

KIT="$(cd "$(dirname "$0")" && pwd)"
REPO_ROOT="$(cd "$KIT/../.." && pwd)"
ORCA_DEV="$REPO_ROOT/out/bin/orca-dev"

if [ "${1:-}" = "--probe" ]; then PROBE_ONLY=1; else PROBE_ONLY=0; fi

probe_providers() {
  echo "== Provider khả dụng trên máy này =="
  python3 - "$KIT/bots.yaml" <<'PYEOF'
import re, shutil, sys
text = open(sys.argv[1]).read()
block = re.search(r'^providers:\n((?:  \w+:.*\n)+)', text, re.M)
found = []
if block:
    for m in re.finditer(r'^  (\w+):\s*\{\s*probe:\s*([^,}]+)', block.group(1), re.M):
        found.append((m.group(1), shutil.which(m.group(1)) is not None))
for name, ok in found:
    print(f"  {'OK ' if ok else '—  '} {name}")
avail = [n for n, ok in found if ok]
print(f"  → có: {', '.join(avail) if avail else 'KHÔNG provider nào trong registry'}")
PYEOF
}

probe_providers
[ "$PROBE_ONLY" = 1 ] && exit 0

if [ ! -x "$ORCA_DEV" ]; then
  echo "⚠ Wrapper $ORCA_DEV chưa có — chạy pnpm dev hoặc pnpm run build:cli trước."
fi

cat <<'EOF'

== BOOTSTRAP CAPTAIN (bước 1 — làm tay 1 lần trong app) ==

Mở app → tạo bot mới với:

  Name:     captain
  Purpose:  Điều phối tổ chức — nhận lệnh owner, dispatch đúng vai theo playbooks,
            verify-first, digest mỗi sáng, không code repo dự án
  Watches:  mentions trong HQ/project room · ticket mới · result events · spending vượt ngưỡng
  Does:     chọn playbook WF1-8 · dispatch 3 bằng chứng · duyệt [PLAN] · verify DoD thật
  Reports:  captain digest sáng · room offers · cảnh báo spending

Sau đó (bước 2):  config/org-chat-kit/infuse-souls.sh          # nạp soul captain

Bước 3 — trong chat captain, yêu cầu:
  "Nạp config/org-chat-kit/bots.yaml rồi offer đủ roster còn lại
   (hub + docker-1 + docker-2), mỗi bot một offer card theo đúng purpose/watches
   trong file. Tôi sẽ bấm Create từng cái."

Bước 4:  config/org-chat-kit/infuse-souls.sh                  # nạp soul hub đã accept
         config/org-chat-kit/infuse-souls.sh --env docker-1
         config/org-chat-kit/infuse-souls.sh --env docker-2

Container map máy con: đọc `environments:` trong bots.yaml (không hardcode).
Máy con (docker): bots ở container được tạo khi captain dispatch lần đầu qua
federation (Phase 2) — infuse-souls --env sẵn sàng nhận.

EOF
echo "Bootstrap card ở trên. Provider ưu tiên mỗi bot: xem 'agent:' trong bots.yaml."
