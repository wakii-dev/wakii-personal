# Team-chat panel → viewer mỏng của AgentOS — thiết kế

Ngày: 2026-12-24 · Chủ trị: B (Vu Khac Hoi) · Trạng thái: approved (brainstorm 2026-12-24)

## Bối cảnh

AgentOS chốt mô hình mới: 1 dự án = 1 organization = nhân viên + bots; captain = MỘT
agent điều phối; ticket chỉ sinh từ harness (`fullflow | quickfix | discovery`); portal
(ui-v2 + api :8080) là nơi điều hành duy nhất. Panel team-chat trong app còn mang cả hệ
room-bot cũ đã retired: Autonomy (cron/CEO profile), MissionControl, Seats hire/adopt,
Digest/Snooze/seat-memory, room settings — không map vào vòng đời nào của hệ mới.

Ngoài ra app build mới (2.4.0, rename Wakii→Orca) bị split-brain 2 db team-chat: main
process đọc `$ORCA_APP_DATA` (wakii dir) còn worker tick + kv storage đọc
`app.getPath('userData')` (Orca dir) — panel rơi room `general`. Đã fix seam tại
`register-core-handlers.ts` (commit `b181046fcc3`): truyền
`process.env.ORCA_APP_DATA || app.getPath('userData')`.

## Nguyên tắc

1. **1 db duy nhất**: `team-chat.db` trong `$ORCA_APP_DATA/team-chat/` — panel, portal,
   CLI kit cùng đọc. Không có db thứ hai, không homes per-bot.
2. **Mutation qua portal api duy nhất** — portal là nơi điều hành; `gate_decisions`
   `decided_by` = người thật qua session portal. Panel là viewer mỏng: mutation duy nhất
   nó gửi là resolve gate.
3. **Vòng đời chuẩn**: ticket → worktree+room → bot build → `[PLAN]` gate → duyệt/wake →
   mr → checkpoint → done. Mọi chức năng còn lại phải map vào vòng đời này.

## Kiến trúc đích

```
┌─ App Orca (argonaut) ────────────┐   ┌─ Portal (agentos) ──────────┐
│ Panel team-chat (viewer mỏng)    │   │ ChatRooms (chat + gate card)│
│  rooms · messages · gửi · gate   │   │ Cần bạn (gates + INV)       │
│        │ IPC                     │   │ Tickets · Checkpoint        │
│  worker tick thu gọn ────────────┼───┤ api :8080 (resolve/wake)    │
│  đọc 1 db: $ORCA_APP_DATA/…      │   │ PG tickets/gate_decisions   │
└──────────────────────────────────┘   └─────────────────────────────┘
```

- Worker tick thu gọn giữ: `consumeOwnerSlot` (send), `publishTail`, `publishRooms`,
  `consumePageReq`/`getPageRes` (older pages). Slots: `team.chat.tail`, `team.chat.rooms`,
  `team.chat.pageReq/pageRes`.
- Renderer IPC giữ: `getTail`, `getRooms`, `getProjects`, `send`, `pageReq`, gate status
  query + gate resolve (mới). Cắt các IPC handler của cụm xoá.

## Cắt (xoá code thật — B chốt 2026-12-24)

Renderer (`src/renderer/src/components/right-sidebar/team-chat/`):
`AutonomyPanel.tsx`, `autonomy-form.tsx`, `autonomy-countdown.ts`, `MissionControl.tsx`,
`TicketsView.tsx`, `SettingsDrawer.tsx`, `settings-sections.tsx`,
`settings-sections-rows.tsx`, `member-card-section.tsx`, `worker-profile.tsx`,
`bot-seat-section.tsx`, `room-meta-section.tsx`, `search-filter*`, + tests/fixtures
cùng cụm. `TeamChatPanel` thu còn section `chat`.

Main: tick sections `maybeSnoozePush`, `maybeDigest`, `seatMemoryTick`,
`consumeSearchSection`, `consumeRoomCmd`; autonomy loop (`autonomy-captain.mjs`,
`autonomy-cron-*`); bot-mention handoff captain (`bot-mention-prod`, `bot-mention-hold-ack`,
`bot-mention-handoff-host`); IPC parity (`captainCmd`/`appSettings`), seat handlers,
autonomy settings, linear-catalog, search section.

Giữ: kit CLI (`team-chat` — bot dùng post `[PLAN]/[DONE]/[ASK]/[BLOCKED]`), parser kind,
`message-ticket-threads` (badge `[TICKET:id]`), `matchWorktreeRoom` auto-follow,
`message-provenance` (nguồn tin bot), `chat-pane-widgets`.

Quy trình xoá: từng cụm 1 commit, `typecheck:node` + build xanh sau mỗi cụm; soi import
graph ngược trước khi xoá (worker tick có dependency chéo qua sections).

## Room captain + wake (B chốt 2026-12-24: per-room captain, không tạo bot)

**Mô hình room theo TEAM-WORKFLOW gốc: room = phòng NHIỀU agent cùng làm việc** —
1 captain điều phối + N workers (mỗi worker worktree riêng, binding sẵn trong bảng
`workers`: pane, name, room, worktree) + owner + system. Roles trong tin:
`captain | worker | owner | system`. Chat = trí nhớ chung (captain embed
research/analysis/design/decision; worker vào room đọc embeds trước). Worker được
wake qua dispatch của captain (`orchestration dispatch/worker-start`) — cơ chế sẵn
có, không đụng panel.

Phần spec này chỉ thêm: **captain trực room** — agent điều phối của room. Captain =
**1 terminal chạy agent captain đã có sẵn** (orca session) — KHÔNG tạo bot/registry
captain mới. Room chỉ lưu binding:

- Cột mới `captain_session_id` trong `rooms` (migration `team-db-schema.mjs`, nullable) —
  giá trị = orca session id của terminal captain (cùng hình dạng `bot_id` trong tickets,
  lấy từ `agent.list`).

- **Epic room** (harness tạo cùng worktree): captain = session của bot nhận ticket
  (`bot_id` trong tickets) — set tự động lúc `open_room_for_worktree`.
- **Room thường** (hq, design…): B gắn captain qua portal (`PATCH /team-chat/{id}/captain`
  {sessionId} — route mới, chọn từ `agent.list` các terminal đang có, ghi db + audit;
  không tạo session mới).
- **Wake trigger** (event-driven, không poll):
  - Portal gửi tin vào room → `agent.send` tới `captain_session_id` của room (thay logic
    tra ticket — epic room captain đã = ticket bot nên hành vi cũ giữ nguyên).
  - Resolve gate epic → wake ticket bot (đã có) — trùng captain nên idempotent.
  - Tin từ CLI/bot không wake (bot gọi bot là vòng lặp) — chỉ portal (người thật) wake.
- Captain `done/idle` vẫn nhận được tin qua `agent.send` inject — không cần tick.

## Worktree → room bất biến

Mọi đường tạo worktree phải tạo room chat cùng lúc:

1. **Harness epic** (agentos): `open_room_for_worktree` — đã có; bổ sung set
   `captain_session_id` = session bot nhận ticket.
2. **App Orca / CLI `orca worktree create`** (argonaut): sau khi tạo worktree thành công,
   main insert room row (status `open`, meta `{worktree}`) — captain bỏ trống, B gắn sau
   qua portal nếu cần bot trực. Room thiếu = INV `worktree_stale` ngược (worktree có mà
   room không) — watchdog báo "Cần bạn".

## Gate card inline (phần mới duy nhất)

- Renderer thấy tin `[PLAN] (gate <id>) [TICKET:tk_*]` — query gate status qua IPC
  (đọc db `gates`) — `pending` → card 2 nút Duyệt / Từ chối.
- Mutation: `POST {portal}/company/gates/{gate_id}/resolve {"resolution": "Duyệt"|"Từ chối"}`
  qua webview portal session.
- Auth: lần đầu cần duyệt (hoặc session hết), app mở BrowserWindow login portal
  (`/auth/login`), cookie persist trong app partition. Không lưu password.
- Sau resolve, portal tự wake bot ticket (`agent.send [GATE]` — đã có tại
  `company_gates.py` commit `23bc839d0`). Panel không tự wake.

## Portal đồng bộ (agentos)

`ChatRooms` FE render gate card inline cho tin `[PLAN]` pending — cùng endpoint resolve,
cùng audit. Không thêm backend mới.

## Testing

- argonaut: `typecheck:node` + build xanh sau mỗi cụm xoá; `TeamChatPanel.test` thu gọn;
  gate card: test render + call seam (không test UI hành vi — AGENTS.md).
- agentos: test resolve plan-gate đã có (3 pass); FE `check:fe`.
- E2E tay: epic bot thật — `[PLAN]` → duyệt từ panel → bot wake post tiếp trong room.

## Thứ tự triển khai

1. B test build hiện tại (fix split-brain `b181046fcc3`) — panel sống lại.
2. Cắt cụm renderer + main (mỗi cụm 1 commit, build xanh).
3. Room captain: migration `captain_session_id` + set từ harness epic + route PATCH portal
   (chọn terminal từ `agent.list`) + wake theo room (thay wake-tra-ticket bằng
   wake-captain).
4. Worktree → room bất biến: đường tạo worktree của app/CLI insert room; watchdog INV
   `worktree_stale` phía agentos.
5. Gate card + webview auth portal.
6. Portal `ChatRooms` gate card inline.
7. E2E với epic bot đang chạy.

## Không làm (YAGNI)

Search filter nâng cao, homes per-bot, gửi file/ảnh, tạo room thủ công, room meta edit,
Tickets management trong panel (portal đã có).
