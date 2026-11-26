#!/usr/bin/env bash
# Setup máy con docker cho tổ chức + sinh link pair cho hub (app Wakii dev hoặc production).
#
# Cách dùng:
#   docker/setup.sh              # up stack, đợi ready, sinh link pair (copy link #1 vào clipboard)
#   docker/setup.sh --links-only # bỏ qua up, chỉ sinh link lại
#   docker/setup.sh --reset      # xóa stack + 4 volume (mất pairing cũ), dựng lại từ đầu
#   docker/setup.sh --open-prod  # như mặc định + mở link #1 bằng app Wakii production (packaged)
#
# Pair vào app dev: paste link vào Settings → Remote Orca Servers → Add Server.
# (App dev không đăng ký scheme orca:// với OS — đừng open link trực tiếp.)
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
COMPOSE_FILE="$ROOT/docker/docker-compose.yml"
COMPOSE=(docker compose -f "$COMPOSE_FILE")
IDE=/opt/orca-server/bin/orca-ide

links_only=0 reset=0 open_prod=0
for arg in "$@"; do
  case "$arg" in
    --links-only) links_only=1 ;;
    --reset) reset=1 ;;
    --open-prod) open_prod=1 ;;
    *) echo "Không hiểu: $arg" >&2; exit 2 ;;
  esac
done

lan_ip() { ipconfig getifaddr en0 2>/dev/null || ipconfig getifaddr en1 2>/dev/null || echo 192.168.1.205; }
LAN_IP="$(lan_ip)"
echo "LAN IP: $LAN_IP"

if [ "$reset" = 1 ]; then
  echo "== Reset: down + xóa 4 volume (pairing identity cũ mất) =="
  "${COMPOSE[@]}" down
  docker volume rm -f wakii-home wakii-orca-data wakii-home-2 wakii-orca-data-2 >/dev/null 2>&1 || true
  links_only=0
fi

if [ "$links_only" = 0 ]; then
  echo "== Up stack =="
  WAKII_LAN_IP="$LAN_IP" "${COMPOSE[@]}" up -d
fi

# Đợi orcad nghe được websocket (handshake 101) trên cổng publish.
wait_ready() {
  local port=$1 name=$2 i
  for i in $(seq 1 60); do
    code=$(curl -s -o /dev/null -w '%{http_code}' --max-time 3 \
      -H "Connection: Upgrade" -H "Upgrade: websocket" \
      -H "Sec-WebSocket-Version: 13" -H "Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==" \
      "http://127.0.0.1:$port/" || true)
    [ "$code" = "101" ] && return 0
    sleep 1
  done
  echo "Timeout đợi $name trên cổng $port (cuối cùng: ${code:-không kết nối được})" >&2
  return 1
}

echo "== Đợi server ready =="
wait_ready 6768 "wakii-server"
wait_ready 6769 "wakii-server-2"

# Sinh link pair: --address là cổng publish trên host (hub dial từ ngoài).
gen_link() {
  local container=$1 host_port=$2
  docker exec "$container" "$IDE" pair --address "$LAN_IP:$host_port" \
    | grep -oE 'orca://pair\?code=[A-Za-z0-9_-]+' | head -1
}

echo "== Sinh link pair =="
LINK1="$(gen_link wakii-server 6768)"
LINK2="$(gen_link wakii-server-2 6769)"

if command -v pbcopy >/dev/null 2>&1 && [ -n "$LINK1" ]; then
  printf '%s' "$LINK1" | pbcopy
  COPIED=" (đã copy vào clipboard)"
else
  COPIED=""
fi

cat <<EOF

Máy con #1 (wakii-server, ws://$LAN_IP:6768)$COPIED:
  $LINK1

Máy con #2 (wakii-server-2, ws://$LAN_IP:6769):
  $LINK2

Pair vào app dev:  Settings → Remote Orca Servers → Add Server → Paste access link (Cmd+V)
Link như password — chỉ cấp quyền truy cập máy con tương ứng.
EOF

if [ "$open_prod" = 1 ] && command -v open >/dev/null 2>&1 && [ -n "$LINK1" ]; then
  echo "== Mở link #1 bằng app packaged (production) =="
  open "$LINK1"
fi
