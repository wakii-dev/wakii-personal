# PORTAL-CONTRACT — giao thức bot ↔ chat ↔ portal

**Version:** 1.0.0 (2026-12-24)
**Trạng thái:** bản văn duy nhất — mọi task plan portal-chat-org trích dẫn tài liệu này.
**Phạm vi:** team-chat là công trường thực thi của tổ chức bot (1 DB, `bot_id` phân định); portal AgentOS là bàn điều khiển quan sát/duyệt; Wakii kit là nền dữ liệu + giao thức.

## 1. Định danh

- **1 DB duy nhất** cho chat tổ chức: `team-chat.db` của Wakii (rooms / messages / workers / gates / tickets / events).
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

## 3. Chat → bot: 5 kênh delivery bảo tồn

Các kênh đưa tín hiệu từ chat về bot — **kênh nào nằm trong file bị cắt (carve-out) phải tách trước khi đổi file đó** (Task P0.2):

1. **Wake room** — tin mới trong room đánh thức bot chờ.
2. **@mention** — bot được nhắc trực tiếp.
3. **Ticket inject** — dispatch task inject vào session bot.
4. **Portal decision slot** — quyết định trên portal chèn vào luồng bot.
5. **Open-items poll** — bot poll "Cần bạn"/open-items định kỳ.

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

---
*Bảo hộ: `check:portal-contract` (P6.1) đọc file này + team-chat.db bằng EXACT cột trên để xác nhận thực thi.*
