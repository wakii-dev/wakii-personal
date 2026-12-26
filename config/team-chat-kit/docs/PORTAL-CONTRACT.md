# PORTAL-CONTRACT — giao thức bot ↔ chat ↔ portal

**Version:** 1.0.0 (2026-12-24)
**Trạng thái:** bản văn duy nhất — mọi task plan portal-chat-org trích dẫn tài liệu này.
**Phạm vi:** team-chat là công trường thực thi của tổ chức bot (1 DB, `bot_id` phân định); portal AgentOS là bàn điều khiển quan sát/duyệt; Wakii kit là nền dữ liệu + giao thức.

## 1. Định danh

- **1 DB duy nhất** cho chat tổ chức: `team-chat.db` của Wakii (rooms / messages / workers / gates / tickets / events).
- **Canonical path (pin cứng)**: db runtime sống dưới `~/Library/Application Support/wakii/` — KHÔNG bao giờ dưới `orca/` hay `orca-dev/` (dual-DB split-brain: conformance ASSERT 1 fail-loud, tk_2d5b70af60).
- **`bot_id` composite key**: mọi hàng dữ liệu định danh theo `(bot_id, room_id | pane | gate)` — seat wakii và seat bot khác không trùng.
- **Env định danh**: `ORCA_BOT_ID` — mặc định `'default'` khi thiếu. Ghi (stamp) lúc INSERT; đọc có thể scope theo `--bot <id>` nhưng mặc định trả hết kèm cột `bot_id` (không breaking cho portal).
- Portal đọc bằng EXACT cột: `id, kind, worktree, status, plan, created_at, resolved_at` (gates) và `dispatched_at` (dispatch_contexts) — schema migration không xóa/các cột này.
- Schema migration phải bump `PRAGMA user_version` + ghi `SCHEMA-CHANGELOG.md`.

## 2. Bot → chat: 16 hành động

| # | Hành động | Bin/lệnh |
|---|---|---|
| 1 | send | `team-chat send "<text>" [--channel c]` |
| 2 | read | `team-chat read [--channel c]` |
| 3 | seat | workers register (`workers-reg.py`) |
| 4 | event | `team-orch` event emit (`decision.made`, `plan.approved`, …) |
| 5 | plan | `team-chat plan "<bước + DoD>" [--channel c]` |
| 6 | gate-wait | `team-chat wait --from <tên> --pattern <regex>` |
| 7 | ask | `team-chat ask "<câu hỏi>"` |
| 8 | done | `team-chat done ... --did --test --evidence` |
| 9 | dispatch | orchestration dispatch (inject) qua harness/portal |
| 10 | resolve | `team-orch gate-resolve --plan --worktree <path>` |
| 11 | cleanup | `team-chat cleanup_worker` |
| 12 | wake | `team-chat wake` / agent.send |
| 13 | ack | reaction/ack tin room |
| 14 | room-lifecycle | open/close room (`team-chat rooms`) |
| 15 | mention | `@mention` trong room |
| 16 | decision-writeback | post `[DECISION] decided_by=<người>, qua portal` |

Quy tắc chung: `--channel` bắt buộc trên mọi lệnh gửi tin; thiếu → fail-loud (không room mặc định).

**Structured payload (P0.3)**: `team-chat send "<text>" --payload '{"text":"…","kind":"ASK","ticket":"tk_…","options":["A","B"]}'` — cột `payload` lưu JSON đầy đủ; `kind` lấy từ payload (JSON wins). Backward compat: send tag text (`[ASK] …`, `[DONE] …`) không payload → `kind` = tag, payload `{"text": …}` như cũ — tag text + JSON cùng tồn tại được, JSON wins.

## 3. Chat → bot: 3 kênh delivery bảo tồn (v1.0.1 — wake/@mention CUT có chủ đích)

Cleanup argonaut (merge 106e1d8c651) đã cắt wake room + @mention khỏi tick — thay bằng inject + poll (không tự dựng kênh mới). Kênh còn lại:

1. **Ticket inject** — dispatch task inject vào session bot (kênh chính).
2. **Portal decision slot** — quyết định trên portal chèn vào luồng bot qua inject.
3. **Open-items poll** — bot tự poll "Cần bạn"/open-items định kỳ.

⚠ Captain KHÔNG dậy khi room có tin thường — chỉ dậy khi inject/poll. Room contract (mục 5) + staffing-on-create bù trừ: brief việc được gán ngay khi tạo room (atomic).

## 4. Vòng quyết định (HITL)

```
ask (bot) → surface (portal "Cần bạn" / room) → decide (người thật)
  → write-back: post "[DECISION] decided_by=<người>, qua portal" vào room
  → echo (bot nhận, tiếp tục công việc)
  → audit: event `decision.made` + gate_decisions (decided_by, action, note)
```

- ủy quyền bot resolve phải ghi rõ trong note (decided_by = bot thực hiện, note "Ủy quyền bởi B").
- autonomy mode (opt-in per org, default OFF) vẫn ghi audit `autonomy mode` — không tắt watchdog.

## 5. Room contract

- **1 worktree = 1 room**; room id = slug basename của worktree (`roomIdForWorktree`).
- **`--channel` bắt buộc** — không room mặc định; CLI thiếu cờ phải fail-loud.
- Room epic fullflow: `epic-<id>`; quickfix/project: room dự án (`#design` hoặc tương đương).
- Tin rác không được post: mọi tin là một trong PLAN / DONE / BLOCKED / ASK / DECISION hoặc dữ liệu_ROOM (đọc) — status update ngắn vẫn phải gắn room đúng.

## 6. Unification — CONSISTENCY ƯU TIÊN CAO NHẤT (B chốt 25/12)

Trên tốc độ, trên tiện, trên số tính năng. 3 luật:

1. **Room không tự giữ trạng thái** — mọi hiển thị derive từ DAG. Room là mắt nhìn, không phải nguồn sự thật.
2. **Mọi action trong room phải update DAG** — không có action "chỉ nói": tin room không phản ánh vào DAG = tin rác.
3. **Một trạng thái = mọi mặt hiển thị giống nhau** — room/portal/map lệch nhau là **bug render**, không phải 2 sự thật.

Vai trò `check:portal-conformance` nâng từ "test bảo hộ" thành **ENFORCEMENT của consistency**: mọi PR chạm kit/harness/portal không xanh = **block merge** (không phải note).

Mọi design/spec/ticket từ nay PHẢI có mục **"Consistency check"**: chứng minh thay đổi không tạo nguồn sự thật thứ hai. Áp dụng mẫu: Brain routing (V1) đúng nguyên tắc — Brain đọc DAG, không tự giữ workflow riêng; Epic UI render từ DAG, không parse text messages làm state.

## 6. Phân tầng kit ↔ harness (B duyệt 24/12)

Nguyên tắc: **harness nắm orchestration semantics; kit nắm local enforcement; harness gọi kit qua bin/RPC cho mutation — không reimplement logic 2 nơi** (bài học plan-gate double-source).

| # | Nguyên tắc | Nội dung |
|---|---|---|
| (a) | ENFORCEMENT LOCAL — kit | Fence send, plan-gate hook, containment, send/plan/resolve bins. Lý do: enforcement thời gian thực tại process agent, phải sống khi harness chết. Kit PHẢI standalone — hợp đồng chỉ với team-chat.db, không phụ thuộc harness. |
| (b) | ORCHESTRATION SEMANTICS — harness | Staffing-on-create, SLA/watchdog/merge queue, room-id + room naming (compute qua lib kit, không reimplement), ticket routing repo→bot, PolicyGate rules evaluate. Execution resolve vẫn gọi kit bin (mutation qua fence). |
| (c) | MUTATION qua fence | Mọi lớp đi qua fence kit — không ai ghi team-chat.db ngoài bin/RPC fence. |
| (d) | Phụ thuộc 1 chiều harness→kit | Kit KHÔNG BAO GIỜ gọi ngược harness — harness chết = agent vẫn code an toàn + báo cáo room, chỉ mất điều phối mới. |
| (e) | Schema bin call = hợp đồng phụ | Đổi args/return phải bump version đồng bộ cả 2; conformance suite test CẶP PHIÊN BẢN (kit N + harness M), không test từng cái riêng. |
| (f) | Logic thuộc đúng 1 lớp | Gray zone fail-safe: về enforcement + ASK B. Không có logic 2 nơi (bài học plan-gate double-source). |

**Gray zone đã phân xử:** parse `[TICKET:tk_…]` — FORMAT định nghĩa 1 lần trong contract (mục 2), mỗi bên dùng chung spec parse, không tự chế riêng. Brain/kit đọc org memory: read-only qua canonical DB (pattern portal).

## 6.1 Autonomy Policy v1 (B chốt 24/12 — áp dụng Epic E + P6.2)

1. Scope mở đầu: CHỈ quickfix ≤1 file tự resolve gate. Fullflow checkpoint luôn human, KHÔNG ngoại lệ.
2. Cap tự-merge: 3 PR/ngày. Vượt → chờ B.
3. Merge authority standing: bot tự merge khi Warden review + tests xanh; còn lại chờ B duyệt.
4. SLA: gate pending 4h / ASK 24h / bot_stuck 30ph — quá hạn nhắc → escalate ladder.
5. Mọi quyết định tự động: decided_by=autonomy(scope) + audit đầy đủ; Warden/Auditor đối trọng.

**Bảng phân loại logic:** enforcement local = fence send, plan-gate hook, containment, send/plan/resolve bins. Orchestration semantics = staffing-on-create, SLA/watchdog/merge queue, room-id + room naming, ticket routing repo→bot, PolicyGate evaluate. Room-id = semantics (harness API `GET /chat/rooms/for-worktree?path=`), lib thuần roomIdForWorktree nằm kit (nguồn duy nhất của quy tắc slug).

---
*Bảo hộ: `check:portal-contract` (P6.1) đọc file này + team-chat.db bằng EXACT cột trên để xác nhận thực thi.*
