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
  avail=0
  while IFS=$'\t' read -r name probe; do
    [ -z "$name" ] && continue
    if command -v "${probe%% *}" >/dev/null 2>&1; then
      printf '  OK  %s\n' "$name"; avail=$((avail+1))
    else
      printf '  —   %s\n' "$name"
    fi
  done < <(python3 "$KIT/lib/orgkit.py" providers)
  [ "$avail" -eq 0 ] && echo "  → KHÔNG provider nào trong registry cài trên máy"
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

Container map máy con: `lib/orgkit.py env <name>` (không hardcode).
Máy con (docker): bots ở container được tạo khi captain dispatch lần đầu qua
federation (Phase 2) — infuse-souls --env sẵn sàng nhận.

EOF
echo "Bootstrap card ở trên. Provider ưu tiên mỗi bot: xem 'agent:' trong bots.yaml."
