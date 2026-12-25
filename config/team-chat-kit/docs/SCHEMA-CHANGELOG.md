# SCHEMA-CHANGELOG — team-chat.db

Mỗi thay đổi schema của team-chat.db GHI 1 mục ở đây (version, bảng/cột, lý do).
Nguồn migrations: `kit/lib/team-db-schema.mjs` (MIGRATIONS 1:1 với plugin).

## Deprecate rule

- Cột/bảng mà portal đọc trực tiếp (**cột portal**: gates `id/kind/worktree/
  status/plan/created_at/resolved_at`; messages `id/kind/payload/ts/room/sender/
  role`; rooms `id/status/worktree/feature/repo/created_at`) phải GIỮ tối thiểu
  **1 version** trước khi xoá: version N đánh dấu deprecated (comment trong
  migration + mục changelog), version N+1 mới được DROP.
- `PRAGMA user_version` PHẢI = max version sau mỗi lần migrate (assert bởi
  `scripts/migration-checklist.mjs` — portal F3 đọc giá trị này).
- Migration KHÔNG được sửa nội dung sau khi đã ship (append-only).

## Hiện tại

- **Version hiện tại: 20** (23 mục migration — một số version gộp nhiều DDL).
- Checklist chạy tự động: `node config/team-chat-kit/scripts/migration-checklist.mjs`.

## Changelog

| version | thay đổi | lý do |
|---|---|---|
| 1 | rooms, messages, workers, kv (schema gốc) | nền team-chat |
| 2 | + tickets table | ticket tracking |
| 3 | + events bus | FI-96 wake pattern |
| 4 | + ledger | usage tracking |
| 5 | + commands queue | dispatch commands |
| 6 | + gates (bản sớm) | plan-gate |
| 7–9 | tickets/kv mở rộng | lane/cron |
| 10 | + schema_migrations framework | migration versioning |
| 11 | rooms meta/captain | staffing-on-create |
| 12 | + gates (HOI-56) | plan-gate DB cứng — portal đọc |
| 13 | + timeline trigger tickets | HOI-76 — mọi đổi status vào events |
| 14 | tickets dispatch/pr_url | MR lifecycle |
| 15 | + workers meta/dispatch | orchestration mapping |
| 16 | index rooms/worktree | INV5 tra cứu |
| 17 | + dispatch_intents | BO-003 intent→claim→run |
| 18 | + company_* (registry/squads/positions) | Core Bots |
| 19 | + recipe_runs/recipes | recipe engine |
| 20 | dọn dẹp + index | hiệu năng |

(Số liệu chi tiết từng version xem `lib/team-db-schema.mjs` — bảng này là
bản tóm tắt cho reviewer portal + deprecate rule.)
