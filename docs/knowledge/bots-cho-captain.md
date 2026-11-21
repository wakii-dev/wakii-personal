# HƯỚNG DẪN CAPTAIN DÙNG BOT ĐIỀU PHỐI (Feature B+C, 21/11)

> Bot = nhân vật AI bền (SOUL.md bản sắc · MEMORY.md trí nhớ · connector riêng).
> Worker terminal = thợ phiên (pane, spawn theo task). Hai lớp BỔ SUNG nhau.

## 1. BOT LÀM GÌ TỐT (khác worker terminal)

- Việc cá nhân LẶP LẠI theo lịch: watch Linear PR mới · triage issue · báo cáo sáng
- Nhớ lâu: MEMORY.md tích lũy — bot càng làm càng hiểu ngữ cảnh
- Chat từ xa: duyệt/xử lý qua phone (connector + approval)
- Worker terminal vẫn là lựa chọn cho code nặng theo pipeline 5-stage

## 2. LỆNH HÀNG NGÀY (CLI)

- `orca bot list` — xem bot + chat count
- `orca bot create --offer --name <tên> --purpose "<1 câu>" --template coding`
  → card đề xuất hiện trong chat, owner bấm duyệt mới thành bot
- Chat với bot: tab Bots trong app (hoặc @tên-bot trong room nếu đã gán ghế)

## 3. GÁN BOT VÀO ROOM (Feature C)

- Seat alias: kv `team.chat.botseat.<room>.<seatId>` = botId
- Sau đó tin room chứa `@<tên-bot>` → router hand-off vào Chat của bot
  → bot xử lý → REPLY NGƯỢC LẠI ROOM (role bot, cả team đọc)
- Bot phải có Chat ≥1 lần (mở tab Bots chat 1 câu là tự tạo)
- Gate: bot chưa có Chat → ACK "🤖 <bot> chưa có Chat — mở Bots để khởi tạo"

## 4. QUY TẮC PHÂN CÔNG (Captain quyết)

- Code nặng theo pipeline 5-stage → worker terminal (team-orch worker-start)
- Việc cá nhân lặp lại · watch · báo cáo · triage → BOT (SOUL + automations)
- Bot mới tạo: chọn template theo nghề (coding: PR review · Bug investigation ·
  Dependency updates · Security check...) — automations mẫu gắn sẵn

## 5. SEED WORKER BOTS (auto khi cài app)

- App startup tự tạo bot cho roster (trừ captain) — seed exclusive, skip bot trùng
- Gate Settings › Bots (off → skip toàn bộ)
- SOUL sinh từ agent brief · MEMORY seed rỗng tích lũy sau

## 6. HẠN CHẾ HIỆN TẠI

- Room #orca cần claim per room — 2 app cùng room tranh claim (stale 10')
- Bot connector là cá nhân bot — không chia sẻ tự động cho worker khác
