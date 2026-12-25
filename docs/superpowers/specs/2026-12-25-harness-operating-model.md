# HARNESS OPERATING MODEL — hợp nhất mô hình hoạt động (v1)

> Status: DRAFT cho Wakii review → Owner duyệt. Spec viết CHO AGENT ĐỌC — ngôn ngữ
> hợp đồng: actor nào làm gì qua bin/RPC nào, bất biến nào phải giữ, fail mode khi
> hỏng. Style theo PORTAL-CONTRACT v1.0.1 (`config/team-chat-kit/docs/PORTAL-CONTRACT.md`
> — doc này KHÔNG thay thế contract kit, chỉ mô tả tầng orchestration bên trên).
>
> Phạm vi: chỉ gom những gì ĐANG CHẠY sau V1–V4 merged. KHÔNG thêm subsystem mới.
> Mục 6 để trống chỗ "Pilot V5 — bổ sung sau".

## 0. Nguồn (single-spine state)

| State | Nơi ở | Ghi | Đọc |
|---|---|---|---|
| Team-chat (rooms, workers, messages, gates, tickets) | `team-chat/team-chat.db` | CHỈ qua bin kit fence (`team-chat`, `team-orch`) hoặc harness bootstrap room của mình (staffing-on-create) | mọi actor, read-only |
| Orchestration DAG (tasks, dispatch) | orca runtime qua RPC (`orchestration.*`) | CHỈ harness API / coordinator bound run | portal read-only |
| Portal registry (orgs, tickets, task_owners) | PG agentos | qua portal API harness | portal |
| Worklog seat (changes/chats/replies) | RAM api process | portal tự quan sát | portal |

BẤT BIẾN SP-0: không ai ghi `team-chat.db` ngoài bin fence kit + staffing bootstrap
(harness seed room MỚI của mình trước khi có identity nào — company_gates.py:173
pattern SQL thẳng bị CẤM cho gates/status; mutation luôn `team-orch`).
Fail mode: ghi ngoài fence = lỗi hợp đồng, watchdog không phát hiện tự nhiên —
code review + conformance gate là lớp bắt.

## 1. Actors + vòng đời tổng

| Actor | Là gì | Mutation qua |
|---|---|---|
| Owner (B) | người duyệt cuối (gate human-only cho fullflow, merge PR) | portal UI / mail |
| Wakii coordinator | điều phối đa bot, review tech ủy quyền, sinh ticket | `orca orchestration`, `team-orch` |
| Brain | não trung tâm 1 org: org memory `org.brain.*`, routing epic → worker-start, trực room captain | kit bin; KHÔNG có quyền bỏ fence/plan-gate |
| Captain-trực | seat `workers.name='captain'` của room; giao brief, theo dõi [DONE]/[BLOCKED], cleanup khi epic đóng | brain-route lib → `team-orch` bin |
| Worker | pane làm việc per việc trong epic room | bin kit; báo cáo qua card |
| Harness (portal api) | expander/intake/watchdog/tick auto-advance | portal PG + RPC orchestration + bootstrap room |
| Warden | review độc lập / MR autonomy review | bin kit |

Single-spine: Owner → Wakii coordinator → Brain/captain-trực → worker. Chi chỉ
báo cáo lên não; não là đầu mối duy nhất với portal (3 kênh delivery, §4).

## 2. Vòng đời ticket

### 2.1 Sinh ticket
- CỔNG DUY NHẤT: `POST /harness/tickets` `{orgId, route: quickfix|fullflow|discovery, title, spec, repos[], botId?}`.
- `botId` phải là UUID bot đã gắn org (`org_bots`) — sai = 404.
- Expander sinh root + phases theo template: quickfix = `fix→mr`; fullflow =
  `shape→build→quality_gate→mr→review`; discovery = `analysis→proposal`.
- Tick 15s auto-advance phase kế khi phase trước `completed` (server-side loop
  `advance_tick_loop` — phase kế tự dispatch KHÔNG cần portal mở).
- BẤT BIẾN tuần tự: 1 quickfix / (org, repo) đang live (INV quickfix_parallel);
  fullflow worktree bắt buộc riêng `epic-<suffix>` (INV missing_worktree).
  Fail mode: 409 kèm lý do — caller đợi hoặc cancel ticket cũ.

### 2.2 Quickfix lifecycle (worktree main)
1. Dispatch `fix` cho bot → bot post `[PLAN] [TICKET:tk]` vào room `#design`
   (room mặc định dự án) → plan-gate chặn ghi file tới khi resolve.
2. Gate resolve: quickfix ≤ 1 file — bot TỰ resolve (Autonomy Policy v1);
   > 1 file — duyệt coordinator/Owner. Resolve = `team-orch gate-resolve
   --worktree <path>` (đóng marker + approve DB + event `plan.approved`).
   Containment theo worktree CHỨA FILE — marker key là cwd trần.
3. `fix` xong → `[DONE]` 3 phần (đã làm/cách test/bằng chứng) → tick dispatch `mr`.
4. `mr`: nhánh mới từ target branch, commit scoped conventional **Closes #<issue>**,
   KHÔNG AI attribution, push, PR. KHÔNG merge tự do.

### 2.3 Fullflow lifecycle (worktree epic)
- `_ensure_worktree`: `worktree.create` `epic-<suffix>` → **staffing-on-create
  atomic** (`open_room_for_worktree`): room + captain seat + BRIEF việc đầu
  CÙNG transaction — không room trống chờ. BRIEF idempotent (1 BRIEF/room).
- Checkpoint human-only: quality_gate/mr/review là gate Owner duyệt
  (Autonomy Policy v1 — chỉ quickfix ≤1 file được tự resolve).
- MR target = default branch remote (agentos = `main`, wakii = `wakii-dev`).

### 2.4 Vòng đời captain-trực (Brain routing, Option B)
1. Epic mới → Brain spawn worker pane qua `team-orch worker-start --room
   <epic> --worktree <path> --prompt <brief> --agent claude --background`
   (lib `brain-route.mjs` — mutation qua bin fence) SAU staffing, cùng tick.
2. Captain tail room: `workerOutcomes(db, room, since)` phân loại `[DONE]`/
   `[BLOCKED]` worker (payload JSON contract).
3. `[BLOCKED]`/`[ASK]` → `escalationText` card `[ASK] [TICKET:tk]` → route
   Brain/portal (3 kênh delivery).
4. Epic đóng (`tickets.status='done'` theo room) → `team-orch cleanup
   --worktree <path> --room <room>`: dọn worker pane + worktree; captain seat
   CHỈ release khi room không còn worker `term_` active (không ghost,
   idempotent). Room không map ticket → KHÔNG cleanup mù (`epicTicketStatus`
   null).

## 3. Hợp đồng từng kênh

### 3.1 Bin `team-chat` (chat + gate data)
- Lệnh: `send|plan|done|ask|blocked|rooms|read|open-items` — `--channel <room>`
  BẮT BUỘC (fail-loud exit 2; escape hatch `TEAM_CHAT_DEFAULT_ROOM` chỉ cho
  machine/test).
- Card payload structured (P0.3/V3): `--payload '<json>'` `{text, kind, ticket,
  worker, options}` — JSON wins; tag text `[ASK|DONE|BLOCKED|PLAN|DECISION|BRIEF]`
  backward compat. Field `worker`: explicit wins, không có thì AUTO-stamp tên
  registration (role worker, `ended_at IS NULL`); captain/owner không stamp.
- Bất biến: tin `[DONE]` phải đủ 3 phần (hiến pháp §0.0 — kit trả lại nếu thiếu);
  dedupe 120s per (sender, text hash).
- `open-items`: quét DB, thứ tự xử lý ①lost ②hỏi/blocked ③unack ④undone; chip
  nhận `[ASK]`/`[BLOCKED]` structured, hiện `worker (ticket)`. Fail mode:
  không lấy được terminal list → bỏ qua loại lost (không báo giả).
- Fail mode chung: exit ≠ 0 + stderr rõ ràng — caller không được nuốt.

### 3.2 Bin `team-orch` (mutation orchestration)
- `worker-start`: spawn pane worker; 1-dispatch lock; `--background` không chặn
  turn captain. Fail: spawn lỗi → captain escalate, tick sau thử lại.
- `gate-resolve --worktree <path> [--plan]`: đóng marker + approve gates DB +
  event `plan.approved`. KHÔNG có `--id` — chỉ plan-gate team.
- `cleanup --worktree <path> [--room <room>] [--harvest]`: thu hoạch → đóng
  terminal → verify pane chết mới pop registration (chưa chết GIỮ entry) → xoá
  worktree → `--room`: release captain seat chỉ khi không còn worker active.
  Fail mode: worktree remove fail = exit 1 — KHÔNG im lặng.
- `room-close|room-delete`: đóng khung / xoá registry + tin.

### 3.3 Harness API (portal)
- `POST /harness/tickets` — intake validator + expander (§2.1).
- `POST /harness/tickets/{id}/cancel` — RPC mutation runUse+taskUpdate, không
  ghi sqlite runtime thẳng.
- `GET /orgs/{id}/chat/workers` — presence READ-ONLY: assert `PRAGMA
  user_version >= 12` trước đọc; room identity = `rooms.id` đọc thẳng; nguồn
  panes = bảng workers (pane chết chậm 1 nhịp — ghi rõ FE); status
  live/stall(15')/ended; lọc org_repos. KHÔNG UPDATE.
- Watchdog `watchdog_findings` (tick 15s): INV1 quickfix song song, INV2 thiếu
  worktree, INV4 plan-missing, INV5 room thiếu, INV6 duplicate title, INV7
  captain-trực >10' (`AGENTOS_CAPTAIN_STAFFING_MINUTES`) → tự staffing theo bot
  ticket hoặc escalate `captain_missing`; chạy cả khi không còn ticket.
  Fail mode: findings → "Cần bạn" — harness KHÔNG tự sửa ngoài staffing INV7.

### 3.4 Conformance + delivery (P6.1)
- Gate `check:portal-contract` bảo hộ diff kit: EXACT columns db, 3 kênh
  delivery (room card / portal API / event), flow replay send→gate→resolve→
  marker→event với realpath containment.
- Schema bin call = hợp đồng phụ kit↔harness — đổi args/return phải bump
  version đồng bộ cả 2, conformance test CẶP phiên bản.
- Phụ thuộc 1 CHIỀU harness→kit; kit standalone khi harness chết (agent vẫn
  code an toàn + báo cáo room, chỉ mất điều phối mới). Gray zone → fail-safe
  về enforcement + ASK Owner.

### 3.5 Autonomy Policy v1
- Quickfix ≤ 1 file: bot tự resolve plan-gate; > 1 file: duyệt human.
- Fullflow checkpoint: luôn human (quality_gate/mr/review).
- Cap tự-merge 3 PR/ngày; merge authority: review Wakii + tests xanh (báo
  từng PR trước merge); decided_by=autonomy(scope) + audit.
- SLA: gate 4h / ASK 24h / bot_stuck 30ph.
- `autonomy.execution_model` mặc định `inject` — Option B (room) chuyển sau
  khi V5 pilot đạt (quyết Owner).

## 4. Fail mode hợp nhất (tổng bảng)

| Hỏng | Phản ứng |
|---|---|
| RPC orca chết | portal 503 → FE fallback mock/repos PG; kit vẫn standalone |
| team-chat.db schema cũ | assert user_version fail-loud; đọc trả [] không văng |
| Dispatch fail | cleanup ticket mồ côi + INV duplicate_ticket (T2) |
| Worker pane chết | open-items ①LOST + crew-recovery; watchdog ghost check |
| Room mồ côi captain | INV7 staffing tự động / escalate |
| Gate không ai duyệt | SLA 4h → escalate; ASK 24h |

## 5. Không có gì ở mục này — dành chỗ mở rộng sau duyệt Owner.

## 6. Pilot V5 — kết quả (2026-12-25)

Ticket thật: wakii #239 (claim key spawn không TTL — bom giờ claim-lost) qua
tk_a520b8b2aa. PR #258 merged squash 12:27:43+07.

| mốc | giờ (+07) | delta t0 |
|---|---|---|
| t0 tạo ticket (harness intake) | 12:20:25 | — |
| t1 dispatch fix (auto-advance) | 12:20:40 | 15s |
| t2 [PLAN] card payload ticket+worker (protocol V3) | 12:23:38 | 3m13s |
| t3 plan-gate resolved (autonomy ≤ ngưỡng policy v1) | 12:23:39 | 3m14s |
| t4 [DONE] fix 3 phần | 12:24:27 | 4m02s |
| t5 dispatch mr + commit (auto-advance) | 12:24:50 | 4m25s |
| t6 PR #258 mở | 12:25:06 | 4m41s |
| t7 merge squash (review Wakii + owner) | 12:27:43 | 7m18s |

Đọc pilot:
- **Thời gian**: ticket→PR 4m41s, ticket→merge 7m18s — auto-advance 2 lần
  không ai bấm; nhanh hơn model A (tham chiếu V1–V4: ~15–60ph phụ thuộc bấm).
- **Tự-merge vs checkpoint**: 0 checkpoint human trong fix (quickfix ≤ ngưỡng,
  đúng Autonomy Policy v1); PR KHÔNG tự merge — đúng flow review+owner.
- **Ghost**: 0 phát hiện (pilot quickfix — vòng đời epic room đầy đủ worker
  pane spawn chưa kích hoạt, cleanup epic room không áp dụng).
- **Chi phí**: 1 session bot + room cards; token count chưa lấy từ runtime —
  đo bằng turns (4 card room).

Hạn chế pilot: mẫu 1 ticket, quickfix nhỏ. Dashboard đầy đủ:
`v5-pilot-dashboard.html` (artifact chat Owner). Quyết định bỏ/giữ model A
thuộc Owner dựa trên bảng trên + hạn chế.
