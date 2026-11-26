# INSTALL — dựng tổ chức trên máy MỚI từ zero

Mọi thứ cần thiết đã ở trong repo/app — không phụ thuộc file nào ngoài máy cũ.
Kit tự nhận diện máy qua `bots.yaml` (`environments:` map container — thêm máy
con = thêm entry, không sửa script).

## A · Máy HUB mới (máy của owner)

```bash
# 1. Code + app dev
git clone <repo wakii-organization> && cd wakii-organization
pnpm install && pnpm dev            # app dev lên (hoặc cài bản packaged)
# Bản packaged: kit có sẵn tại <app>/Contents/Resources/org-chat-kit
#               + 37 skills tự cài theo manifest pin version app

# 2. Kiểm tra đủ điều kiện nền
config/org-chat-kit/check-providers.sh        # provider mỗi máy (exit 1 nếu bot BLOCKED)
config/org-chat-kit/verify-install.sh         # doctor toàn bộ (xem dưới)

# 3. Dựng máy con (nếu máy này làm hub điều phối — xem mục B)

# 4. Bootstrap bots (một lệnh — drive UI thật qua CDP + infuse souls)
config/org-chat-kit/seed-bots.sh              # 9 hub bots + souls, idempotent
# Fallback khi không tự động được (không CDP / muốn duyệt tay từng bot):
#   setup-bots.sh in bootstrap card → tạo captain tay → captain offer phần còn lại
```

## B · Máy CON mới (docker worker join tổ chức)

```bash
# 1. Image — build từ repo này (Dockerfile đã có layer claude CLI + PATH)
docker build -t wakii-server:latest docker/

# 2. Stack
docker compose -f docker/docker-compose.yml up -d   # hoặc docker/setup.sh
#    setup.sh tự: dò LAN IP → up → đợi ready (WS 101) → sinh link pair

# 3. Pair về hub: paste link pair vào app hub (Settings → Remote Orca Servers
#    → Add Server). Pairing identity sống trong external volumes — recreate
#    không mất.

# 4. Đăng ký máy mới vào tổ chức (hub side):
#    bots.yaml thêm:  - name: <tên-máy>
#                       container: <tên-container>
#    → check-providers / infuse-souls --env <tên-máy> tự nhận

# 5. Agent CLI: image mới có sẵn claude; image cũ:
docker exec <container> sh -c 'curl -fsSL https://claude.ai/install.sh | bash'
#    PATH đã có /home/orca/.local/bin qua compose environment
```

## C · Yêu cầu nền

| Thành phần  | Tối thiểu                               | Ghi chú                         |
| ----------- | --------------------------------------- | ------------------------------- |
| Node + pnpm | theo package.json                       | hub dev                         |
| Docker      | compose v2                              | máy con                         |
| Agent CLI   | 1 trong registry `providers:`           | check bằng `check-providers.sh` |
| Mạng        | hub ↔ máy con cùng LAN (hoặc Tailscale) | pairing address tự dò           |

## D · Doctor sau cài (một lệnh)

```bash
config/org-chat-kit/verify-install.sh
```

Check: kit nguyên vẹn · validator routing · provider mỗi máy · bots + soul
stamps (stale?) · stack máy con + WS handshake · skills manifest sync.
Exit 0 = máy sẵn sàng làm việc.
