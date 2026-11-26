---
name: bot-setup
description: Check và chuẩn hoá việc setup bots của tổ chức — state machine idempotent từ provider → captain → roster → souls → READY, điều phối check-providers/setup-bots/infuse-souls. Captain chạy khi bootstrap, thêm máy, hoặc nghi lệch roster.
agents:
  - 'captain'
---

# Bot setup — check & chuẩn hoá (SOP idempotent)

Mọi lần chạy ĐI QUA CÙNG một state machine, chỉ làm gì còn thiếu, hội tụ về
READY. KHÔNG có đường tắt "nhớ lần trước" — check lại từ đầu mỗi lần.

## State machine

```
S0 provider  →  S1 captain  →  S2 soul captain  →  S3 roster offer
            →  S4 owner accept  →  S5 infuse all  →  S6 verify  → READY
```

Chạy từ S0; lỗi ở state nào xử state đó rồi chạy lại từ đầu (idempotent).

## S0 · Provider mỗi máy

```bash
config/org-chat-kit/check-providers.sh        # exit 1 = có bot BLOCKED
```

- BLOCKED → dừng: cài provider thiếu (hub: npm/native install; máy con:
  `docker exec <container> sh -c 'curl -fsSL https://claude.ai/install.sh | bash'`)
  rồi check lại. KHÔNG tiếp tục khi bot chưa có provider chạy.

## S1 · Captain tồn tại?

```bash
ls ~/.orca/bots/captain/SOUL.md 2>/dev/null
```

- Chưa có → chạy `seed-bots.sh` (drive UI thật qua CDP, idempotent, tạo đủ
  9 hub bots + infuse souls). Không tự động được (không CDP) → fallback
  `setup-bots.sh` bootstrap card, owner tạo captain tay, captain offer phần còn lại.

## S2 · Soul captain hiện hành?

```bash
config/org-chat-kit/infuse-souls.sh --check   # CURRENT/MISSING/STALE, exit 1 khi stale
config/org-chat-kit/infuse-souls.sh           # nạp/upgrade (backup tự động)
```

- STALE → upgrade trước khi captain làm gì (soul cũ = kỷ luật cũ).

## S3 · Roster offer

So sánh `orca bot list` (máy này) với `bots.yaml` (hub + env hiện có):

- Bot còn thiếu → TỪ CHAT captain: `orca bot create --offer --name <n>
  --purpose <đúng bots.yaml> [--watches ..] [--does ..] [--reports ..]`
  — mỗi bot MỘT offer card. Máy con: bot sinh khi dispatch lần đầu (Phase 2).
- Bot thừa (có thật, không trong bots.yaml) → báo owner quyết: thêm vào yaml
  hay retire — không tự xóa.

## S4 · Owner accept (gate)

Owner bấm Create từng card trong app. Không bot nào tồn tại khi chưa qua
gate này. Captain theo dõi card nào còn treo — nhắc 1 lần/ngày trong digest,
KHÔNG spam.

## S5 · Infuse tất cả bot đã accept

```bash
config/org-chat-kit/infuse-souls.sh                  # hub
config/org-chat-kit/infuse-souls.sh --env docker-1   # mỗi env trong bots.yaml
```

MEMORY.md không bao giờ bị đè. Bot chưa accept → PENDING (bình thường, quay lại S4).

## S6 · Verify — READY khi và chỉ khi

- [ ] `check-providers.sh` exit 0 (mọi bot có provider)
- [ ] `infuse-souls.sh --check` exit 0 (0 SOUL stale/missing — trừ PENDING chưa accept)
- [ ] `orca bot list` ⊇ roster hub của bots.yaml (không thừa không thiếu)
- [ ] `python3 config/org-chat-kit/validate-routing.py` PASS (kit lành)

## Report chuẩn (vào room, ≤8 dòng)

```
BOT-SETUP <máy> — <READY | S<N> kẹt: <lý do>>
bots: <n>/<tổng> accepted · souls: <n> current, <n> pending, <n> stale
provider: <mỗi máy → resolved>
next: <1 việc cụ thể của owner (nếu có)>
```

## Bất biến

1. MEMORY bot không bao giờ bị ghi đè — mọi state, mọi upgrade
2. Bot không tồn tại khi chưa qua owner-accept — không exceptions
3. Soul trước turn đầu — bot accept xong mà chưa infuse không nhận việc
4. Máy mới = thêm entry `environments:` trong bots.yaml rồi chạy lại từ S0
5. Mọi lần chạy report về room — owner luôn biết trạng thái roster
