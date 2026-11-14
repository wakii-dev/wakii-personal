# Wakii Team Chat — Architecture (FI-98 SF-D)

Plugin worker ESM, entry `main.mjs` (chỉ activate + wiring + tick poller).
Logic domain sống trong `lib/*.mjs` — bảng layer dưới là NGUỒN SỰ THẬT, được
`tests/architecture-import-guard.test.mjs` enforce (guard quét import tĩnh).

## Layer map

| Layer | Module | Domain | Import được phép |
|---|---|---|---|
| L0 | `lib/claude-root.mjs` | claude-home root resolver (WAKII_CLAUDE_HOME → room-bind → home) + homeDir/chatDir | (không deps nội bộ) |
| L0 | `lib/orca-cli-bin.mjs` | resolve binary orca + bash Git | (không deps nội bộ) |
| L2 | `lib/wakii-team-chat-config.mjs` | parser subset wakii.yaml team-chat + collector per-room worktree | team-db |
| L0 | `lib/provider-availability.mjs` | check CLI provider cài trên máy (command -v qua sh / where) | (không deps nội bộ) |
| L0 | `lib/story-prompts.mjs` | story launch prompt builders | directives.json |
| L0 | `lib/autonomy-settings.mjs` | settings AUTONOMY per-room (storage key team.chat.autonomy.*) + normalize/clamp | (không deps nội bộ) |
| L0 | `lib/autonomy-poll.mjs` | poll loop task source (throttle 7', dedupe enqueue, wake 1 lần) — seams inject | (không deps nội bộ) |
| L0 | `lib/autonomy-notify.mjs` | HOI-21 mục 8: notification hệ thống nhắc CEO cho ticket blocked/pr_open (dedupe kv 1 lần/ticket/state) — seams inject | (không deps nội bộ) |
| L0 | `lib/captain-reprompt.mjs` | re-prompt seam: captain idle >5' → inject prompt tiếp tục (kv chống spam) | (không deps nội bộ) |
| L2 | `lib/autonomy-captain.mjs` | policy [PLAN] tự duyệt + tin room ticket/blocked + recordDispatchFail attempts→blocked | team-db |
| L2 | `lib/autonomy-pr.mjs` | PR pipeline: review→pr_open + pr_url, fail-safe blocked, giám sát merged→done (KHÔNG auto-merge) | team-db |
| L0 | `lib/setup-workspace-symlinks.mjs` | symlink workspace cho room | (không deps nội bộ) |
| L0 | `lib/team-rooms-worktree-sync.mjs` | sync rooms ↔ worktree | (không deps nội bộ) |
| L1 | `lib/team-db.mjs` | team-chat.db SQLite (initTeamDb WAL + migrations 7 bảng; upsertWorker/tailMessages/takeCommands/tickets) | claude-root |
| L1 | `lib/kit-bins.mjs` | kit guard/repeat-guard, catalog, kitHash, intact, capability, runKit | L0 |
| L2 | `lib/bus.mjs` | chat bus JSONL (readTail/appendLine) + re-export homeDir/chatDir từ claude-root | claude-root, team-db |
| L2 | `lib/team-db-import.mjs` | import JSONL → DB | team-db |
| L2 | `lib/wake.mjs` | wakeRoomCaptain + wakeCaptainFor + wakingRooms | L0, team-db |
| L2 | `lib/story-hooks.mjs` | hooks install/merge vào ~/.claude/settings.json | L1 |
| L2 | `lib/kit-manifest.mjs` | validate kit.json + notify kit-blocked | L1, story-prompts |
| L3 | `lib/team-db-message-pages.mjs` | trang tin cũ (infinite scroll) từ DB | team-db, bus |
| L3 | `lib/registry.mjs` | roster/.workers.json/rooms.json + caches (aliveCache/termsCache) | L0, bus, wakii-team-chat-config, team-db |
| L3 | `lib/story-snapshot.mjs` | quét/đọc story snapshot (.wakii/brackets) + parseWakiiMeta | L0, bus, directives.json |
| L3 | `lib/supervisor.mjs` | captainSupervisor 3-layer + watchWorkers | L0, team-db |
| L3 | `lib/router.mjs` | captainAck/forwardTo/captainRoute (deps-inject, không import nội bộ) | (deps từ main) |
| L3 | `lib/kit-install.mjs` | installKit đồng bộ kit/ ra ~/.claude | L1, bus, kit-manifest, story-hooks |
| L4 | `lib/wakii-save.mjs` | saveWakiiStory fail-closed qua wakii-validate | L1, bus, story-snapshot |
| L4 | `main.mjs` | activate + wiring + tick + re-exports tương thích | tất cả |

## Import rules (guard-enforced)

1. Module `lib/*.mjs` chỉ import module layer THẤP HƠN — cấm cùng layer, cấm ngược, cấm cycle.
2. Cấm mọi lib module import `../main.mjs`.
3. File `lib/*.mjs` mới PHẢI được thêm vào layer map ở guard test (file lạ → test đỏ).
4. State dùng chung (caches, in-flight sets) sở hữu đúng 1 module; module khác nhận qua deps/factory.

## Quy ước test

- `tests/*.test.mjs` — chạy qua `orca plugin test` (runner chỉ nhặt `*.test.*`).
- `tests/*-tests.mjs` — standalone script, chạy tay hoặc bằng run-all loop (exit code từng file).
- Guard 2 lớp: `tests/plugin-shadow-audit.test.mjs` (bug shadow `const X` đè function module-level, scope-aware) + `tests/architecture-import-guard.test.mjs` (layer map trên).
- Rehash: mọi thay đổi dưới `resources/plugins/launch/` phải update fingerprint `bundled-plugins.json`; thay đổi `kit/` thêm kitHash `kit/kit.json` — cùng commit (husky `kit-rehash-check`).

## Bug-class đã chấm dứt (bối cảnh)

- Shadow `const orcaBin` (2 lần lịch sử): local const đè function module-level → Layer-2 respawn nổ im. Guard: plugin-shadow-audit.
- Bare `orcaBin` truyền vào `execFileCb` (watchWorkers + heartbeat — fix FI-98 task 3): resolve binary qua `orcaBin()` tường minh, không truyền bare identifier.

## Still open (feature wakii.yaml team-chat)

- Panel settings chưa có badge "từ wakii.yaml (read-only)" cho roster do mirrorRoster merge đè (review P2 8/11) — làm sau; hiện yaml thắng per-key nhưng panel không hiển thị nguồn.
