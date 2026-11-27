#!/usr/bin/env bash
# Doctor cài đặt tổ chức trên máy BẤT KỲ — một lệnh nói máy sẵn sàng chưa.
# Exit 0 = READY · exit 1 = có gap (in rõ chỗ thiếu).
set -uo pipefail

KIT="$(cd "$(dirname "$0")" && pwd)"
REPO_ROOT="$(cd "$KIT/../.." && pwd)"
REPO_PY="$REPO_ROOT"
command -v cygpath >/dev/null 2>&1 && REPO_PY=$(cygpath -w "$REPO_ROOT")
FAIL=0
ok()   { echo "  ✅ $1"; }
bad()  { echo "  ❌ $1"; FAIL=1; }
warn() { echo "  ⚠️  $1"; }

echo "== 1. Kit nguyên vẹn =="
[ -f "$KIT/bots.yaml" ]    && ok "bots.yaml (roster)"            || bad "thiếu bots.yaml"
[ -f "$KIT/ROUTING.md" ]   && ok "ROUTING.md"                    || bad "thiếu ROUTING.md"
AG_SRC="$KIT/agents"
SK_SRC="$KIT/skills"
[ -d "$AG_SRC" ] || AG_SRC="$REPO_ROOT/.claude/agents"
[ -d "$REPO_ROOT/skills" ] && SK_SRC="$REPO_ROOT/skills"
n_ag=$(ls "$AG_SRC" 2>/dev/null | wc -l | tr -d ' ')
n_sk=$(ls "$SK_SRC" 2>/dev/null | wc -l | tr -d ' ')
[ "$n_ag" -ge 15 ] && ok "agents ($n_ag @ ${AG_SRC#$REPO_ROOT/})" || bad "agents thiếu ($n_ag)"
[ "$n_sk" -ge 30 ]  && ok "skills ($n_sk @ ${SK_SRC#$REPO_ROOT/})" || bad "skills thiếu ($n_sk)"
[ -d "$KIT/skills" ] && { m=$(ls "$KIT/skills" | wc -l | tr -d ' '); [ "$m" -ge 4 ] && ok "kit multi-file skills ($m)" || bad "kit multi-file skills thiếu ($m)"; }
[ -d "$KIT/vendor/claude-bughunter/skills" ] && ok "vendor bughunter" || warn "vendor bughunter thiếu (chỉ cần cho @bug-hunter)"

echo "== 2. Routing khớp =="
if python3 "$KIT/validate-routing.py" >/dev/null 2>&1; then ok "validator PASS"
else bad "validator FAIL — chạy: python3 $KIT/validate-routing.py"; fi

echo "== 3. Skills phân phối =="
if [ -f "$REPO_ROOT/resources/skills/current-manifest.json" ]; then
  m=$(PYTHONUTF8=1 python3 -c "import json,sys;print(len(json.load(open(sys.argv[1], encoding='utf-8'))['skills']))" "$REPO_PY/resources/skills/current-manifest.json" 2>/dev/null || echo 0)
  [ "$m" -ge 37 ] && ok "manifest $m skills" || warn "manifest $m skills (regen: pnpm generate:skill-bundle-manifest)"
else warn "resources/skills/current-manifest.json thiếu (chỉ dev repo)"; fi
if [ -d "$REPO_ROOT/.claude/skills" ]; then
  c=$(ls "$REPO_ROOT/.claude/skills" | wc -l | tr -d ' ')
  [ "$c" = "$n_sk" ] && ok ".claude/skills sync ($c)" || warn ".claude/skills lệch kit ($c vs $n_sk)"
fi

echo "== 4. Provider =="
if bash "$KIT/check-providers.sh" >/tmp/vi-providers.out 2>&1; then
  ok "$(tail -1 /tmp/vi-providers.out)"
else
  bad "$(tail -1 /tmp/vi-providers.out)"
fi

echo "== 5. Bots + SOUL stamps (hub) =="
if [ -d "$HOME/.orca/bots" ]; then
  bots=$(ls "$HOME/.orca/bots" 2>/dev/null | wc -l | tr -d ' ')
  if [ "$bots" -gt 0 ]; then
    ok "$bots bot đã tạo trên hub"
    bash "$KIT/infuse-souls.sh" --check >/tmp/vi-souls.out 2>&1 && ok "SOUL không stale" || {
      st=$(grep -c '^STALE' /tmp/vi-souls.out || true)
      [ "${st:-0}" -gt 0 ] && warn "$st SOUL stale — chạy: infuse-souls.sh" || ok "SOUL check sạch"; }
  else warn "chưa bot nào — chạy setup-bots.sh"; fi
else warn "chưa có ~/.orca/bots — chưa bootstrap captain"; fi

echo "== 6. Stack máy con (nếu có) =="
if command -v docker >/dev/null 2>&1 && docker info >/dev/null 2>&1; then
  for p in 6768 6769; do
    code=$(curl -s -o /dev/null -w '%{http_code}' --max-time 3 \
      -H "Connection: Upgrade" -H "Upgrade: websocket" \
      -H "Sec-WebSocket-Version: 13" -H "Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==" \
      "http://127.0.0.1:$p/" || true)
    code="${code:0:3}"; [ -z "$code" ] && code=000
    [ "$code" = "101" ] && ok "máy con :$p WS handshake" || warn "cổng :$p → $code (máy con chưa lên hoặc ở máy khác)"
  done
else warn "docker không chạy — bỏ check máy con"; fi

echo "== 7. Dockerfile máy con (build được image mới) =="
[ -f "$REPO_ROOT/docker/Dockerfile" ] && ok "docker/Dockerfile (có layer CLI)" || warn "thiếu docker/Dockerfile"

echo
[ "$FAIL" = 0 ] && { echo "VERDICT: READY — máy sẵn sàng."; exit 0; }
echo "VERDICT: CÒN GAP — xem ❌ ở trên."; exit 1
