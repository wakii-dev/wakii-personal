# Org Chat — Thiết kế v1 cho wakii-organization

- **Ngày:** 2026-11-26
- **Quy trình:** brainstorm với owner (HoiVu) — mọi quyết định dưới đây đã được duyệt từng bước
- **Repo:** `wakii-dev/wakii-organization` (private), fork nội dung từ `stablyai/orca` (upstream `main`)
- **Sản phẩm:** edition thứ hai của Wakii — bản cho tổ chức, phát triển song song lâu dài với `wakii-personal`

---

## 1. Bối cảnh & mục tiêu

Wakii personal đã chứng minh mô hình "1 người — nhiều máy": hub desktop pair với các máy con docker
qua `orca-ide serve --pairing-address`, điều khiển qua `--environment`. Bài test 2 container docker
đã chạy end-to-end (pair, repo, worktree, `worker-start --on`, peer mail).

**wakii-organization** xây dựng trên nền đó một lớp điều phối tổ chức: **Org Chat** — phòng chat của
cả tổ chức nơi owner điều hành các bot (cha trên hub + con trên máy con) như một công ty AI.

Upstream `stablyai/orca` **không có team-chat** (đã verify: `src/main/team-chat` không tồn tại) nhưng
có sẵn nền tảng mạnh: `src/main/bots` (bot runtime), `orchestration/federation` (peer mail
`peerMailDeliver/Pull/Ack`, remote run links, `readPairedBotRosters` pattern, worker accounting).
Org chat được xây mới trên các pattern này — **không port code từ wakii-personal**.

## 2. Quyết định đã chốt

1. wakii-organization = edition sản phẩm thứ hai; fork nội dung từ `stablyai/orca`, private; remote
   `upstream` để sync bản gốc; **không chứa code wakii-personal**
2. Org chat là **flagship và chat duy nhất** trong edition này
3. Room model **3 tầng**: org-level (HQ) → project rooms → ticket threads
4. Surface: **full view riêng** trong navigation chính (Rooms | Org Map)
5. v1 demo được **hai máy end-to-end**: room → ticket → dispatch → bot con làm trên máy con → kết
   quả về room
6. Kiến trúc **Approach A**: org chat chỉ sống trên hub; máy con giữ nguyên orca headless, giao
   tiếp qua federation RPC có sẵn
7. Namespace bot: `bot:<name>` (hub) · `bot:<name>@<environment>` (máy con)
8. Kỷ luật: budget per ticket + gates + gate rules tự động + ticket DAG
9. HQ thông minh: captain digest + room tự sinh (offer card) + room templates
10. Tầng quan sát: Org Map + spending guard

## 3. Kiến trúc

```
wakii-organization app (chỉ cài trên HUB)
├── RENDERER — OrgChatView (full view, entry mới trong nav chính)
│   ├── RoomSidebar — room org + project rooms (+ bộ lọc máy)
│   ├── ThreadPane  — messages + composer + ticket threads
│   └── DetailPane  — tabs: Ticket · Workers · Rules
├── MAIN — org-chat-worker (builtin worker thread, pattern worker của orca)
│   ├── OrgChatService    — rules room/ticket/gate/budget
│   ├── OrgChatStore      — org-chat.db (SQLite, app-level, ~ team-chat.db của personal)
│   └── FederationBridge  — roster, dispatch, results, presence
└── RPC: orgchat.* (renderer ↔ worker) + federation RPC có sẵn (worker ↔ servers)

MÁY CON: headless `orca-ide serve` đã pair — KHÔNG cài org chat
```

Nguyên tắc: **room chỉ sống trên hub** — single source of truth. Máy con không biết về room; mọi
lỗi bất đồng bộ hiển thị trạng thái qua message/event trong room, không bao giờ treo UI.

## 4. Data model (org-chat.db)

| Bảng | Trường chính | Ghi chú |
|---|---|---|
| `orgs` | id, name | v1 = đúng 1 org mặc định |
| `rooms` | id, tier (`org`\|`project`), name, repo?, status, meta | HQ = room org thường trực duy nhất; project room bind repo; archive khi repo archive |
| `room_offers` | id, hq_room, proposed_by, payload, status | room tự sinh: bot đề xuất → card trong HQ → owner accept mới thành room |
| `tickets` | id, room, title, status, environment?, worktree?, worker_link?, budget_minutes, budget_tokens, spent_minutes, spent_tokens, blocked_by? | status: `open→dispatched→done/blocked`; `blocked_by` = FK ticket (DAG); budget là ràng buộc vật chất |
| `messages` | id, room, sender, kind, ticket_id?, payload, ts | sender: `user`\|`bot:<name>`\|`bot:<name>@<env>`\|`system`; kind: `text\|card\|event\|dispatch\|result\|gate\|digest`; ticket thread = messages chung `ticket_id` |
| `gates` | id, ticket, type (`merge`\|`deploy`\|`decision`\|`spend`), status, auto, rule_id?, decided_by?, ts | owner duyệt trong thread; `auto: true` khi rule tự approve |
| `gate_rules` | id, org, priority, condition (JSON: max_diff, paths_sensitive, warden_verdict…), action | đánh giá khi có result event; thứ tự priority |
| `spend_daily` | environment, date, tokens, minutes, tickets_done | aggregate cho spending guard |
| `ledger` | id, entity, entity_id, action, actor, detail, ts | audit mọi state change của tổ chức |

**Presence** không lưu bảng — derive từ state của remote run links (working / idle / last seen /
unreachable). Component presence trong UI subscribe từ FederationBridge.

## 5. Federation & vòng đời ticket

Dùng nguyên 3 cơ chế có sẵn của orca federation:

1. **Roster**: gọi `bots.roster` tới từng paired server (pattern `readPairedBotRosters`) → bot con
   hiện trong `@` picker kèm chip máy; server chết → `unreachable`, room vẫn hoạt động
2. **Dispatch**: ticket được giao bot con → `worker-start --on <environment>` → tạo remote run link
   → message `dispatch` vào thread, ticket → `dispatched`
3. **Results**: pull loop run links/peer mail → worker report/finish → message `result` + update
   ticket + accounting (`worker-list` resource accounting) → cập nhật `spent_*` + `spend_daily`
4. Worker chết giữa chừng: `worker-abandon`/fence → system message + ticket → `blocked`

**Vòng đời hoàn chỉnh:**

```
HQ/project room → ticket (budget, blocked_by) → captain phân bot
→ @bot@docker-1 nhận → worktree trên máy con → presence 🔴
→ budget cạn (time hard-limit) / xong việc → result về thread
→ gate_rules đánh giá → auto-approve HOẶC card gate chờ owner
→ done → ledger ghi nhận → spending guard cập nhật
```

**Budget:** time = giới hạn cứng (worker tự dừng); token = ước tính mềm (độ chính xác phụ thuộc
agent CLI — ghi chú rõ trong UI là "ước tính").

**Captain digest:** cron trong org-chat-worker, mặc định bật, sáng mỗi ngày tổng hợp vào HQ: việc
hôm qua, ticket chờ gate, máy idle, chi tiêu.

## 6. UI — OrgChatView (full view)

- Toggle đầu view: **Rooms | Org Map**
- **Rooms mode:** left = HQ + project rooms + nút tạo room; center = thread (composer, @-mention
  với picker đa máy, ticket threads collapsible); right = DetailPane 3 tab:
  - **Ticket**: budget bar, DAG graph (blocked_by), nút gate approve/reject
  - **Workers**: live output qua `worker-read`, presence
  - **Rules**: danh sách gate_rules của org
- **Org Map mode:** sơ đồ sống hub ↔ máy con; bot từng máy với presence; ticket đang chạy; chi
  tiêu hôm nay (spending guard widget) — click ticket → nhảy đúng thread
- Chip máy màu riêng cho mọi element có nguồn environment (message, bot, worker, ticket)

## 7. Xử lý lỗi

| Tình huống | Hành vi |
|---|---|
| Máy con mất kết nối | Room mở bình thường; ticket hiển thị `unreachable`; roster đánh dấu unreachable; remote run links close (cơ chế có sẵn khi pairing đổi) |
| Worker chết giữa chừng | `worker-abandon` → system message → ticket `blocked` |
| Budget cạn | Worker tự dừng → card "cạn budget" → owner gia hạn hoặc đóng ticket |
| Dispatch đến bot không tồn tại | Lỗi rõ ràng dưới dạng message lỗi trong thread; ticket về `open` |
| Owner reject gate | Ticket về `blocked` kèm lý do; ledger ghi |
| spending guard vượt ngưỡng | Cảnh báo vào HQ (spend_daily so ngưỡng cấu hình org) |

## 8. Testing

- **Unit**: OrgChatService (tier validation, ticket status machine, budget enforcement, gate rule
  evaluation, DAG cycle detection), store migrations
- **Integration**: worker thread protocol (renderer ↔ worker ↔ main), FederationBridge với mock
  federation RPC, spend_daily aggregation
- **E2E (manual script)**: 2 container docker như bài test 26/11 — pair hub → room → ticket có
  budget → dispatch bot con → bot con làm trong container → result + gate → owner duyệt → ledger
  đúng

## 9. Phases build (mỗi phase chạy được độc lập)

1. **org-chat worker + DB 3 tầng + full view shell + HQ room** — chat dùng được trong org
2. **Federation**: namespace `@bot@env` + presence + dispatch + results — end-to-end 2 máy
3. **Ticket**: budget + gates thủ công + DAG
4. **Auto-gate rules + captain digest + room tự sinh + room templates**
5. **Org Map + spending guard**

## 10. Ngoài phạm vi v1

- Federated rooms (Approach B — room replicate xuống máy con, hub offline vẫn chạy): v2/v3
- Nhiều org trong 1 hub
- Public server qua internet (LAN-only; Tailscale là đường mở rộng)
- Đếm token chính xác từng agent CLI
- Mobile app

## 11. Rủi ro & câu mở

- **Đếm token** phụ thuộc agent CLI — mitigated: time budget là giới hạn cứng, token mềm
- **Volume message khi DAG lớn** — chưa đo; nếu thread quá dài, v2 thêm summarize
- **Namespace trùng tên bot giữa hub và máy con** — đã chốt `@env` suffix; cần quy ước đặt tên
  được ghi vào docs onboarding
- **Upstream sync**: fork theo dõi `stablyai/orca` `main` — merge định kỳ; conflict nguy hiểm nhất
  ở `src/main/` skeleton (worker registration, nav registration) — ghi chú trong plan từng phase
