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
| L0 | `lib/projects-focus.mjs` | HOI-59: resolve currentPath room list theo worktree focus (ctx.path → terminal focus → ồn-nhất) | (không deps nội bộ) |
| L0 | `lib/autonomy-ceo-profile.mjs` | HOI-38: CEO profile block — học chỉ thị lặp của CEO từ lịch sử room, ghép prompt captain | (không deps nội bộ) |
| L0 | `lib/autonomy-commit.mjs` | HOI-44 p2: commitment tracking — captain hứa "báo sau N phút" → kv, router nhắc đến hạn | (không deps nội bộ) |
| L0 | `lib/autonomy-cron-decide.mjs` | Tier 3 cron: quyết định tick cron 7'/lần (module thuần, bin cron-run.sh đọc) | (không deps nội bộ) |
| L0 | `lib/autonomy-health.mjs` | HOI-44 p1: health ping giờ — captain tự kiểm 5 lớp pipeline, post 1 dòng | (không deps nội bộ) |
| L0 | `lib/autonomy-lane-timeout.mjs` | HOI-37: lane timeout cứng — building quá hạn → blocked + bàn giao (module thuần) | (không deps nội bộ) |
| L0 | `lib/autonomy-persist.mjs` | persist sets AUTONOMY qua restart (autonomyPolicyPosted + wakingRooms kv) | (không deps nội bộ) |
| L0 | `lib/autonomy-quality-gate.mjs` | HOI-46 B2: quality gate trước PR merged-ready — 3 check diff PR | (không deps nội bộ) |
| L0 | `lib/autonomy-sentinel.mjs` | HOI-46 B2: regression sentinel sau merge — smoke vitest, đỏ → 🔴 room | (không deps nội bộ) |
| L0 | `lib/briefing.mjs` | HOI-43: room briefing onboarding ≤10 dòng cho worker/captain mới | (không deps nội bộ) |
| L0 | `lib/captain-respawn.mjs` | HOI-25 S2: captain pane chết → respawn giữ context `claude --resume` | (không deps nội bộ) |
| L0 | `lib/project-tech.mjs` | HOI-40: khối PROJECT-TECH cho brief từ docs/knowledge/*-tech.md | (không deps nội bộ) |
| L0 | `lib/session-report.mjs` | HOI-53 m3: session report — tin tóm tắt phiên (tickets active, PR mở, quả chốt) | (không deps nội bộ) |
| L0 | `lib/watchdog.mjs` | HOI-23 P1: watchdog observe-only — đọc DB/panes, post ⚠️ worker chết | (không deps nội bộ) |
| L0 | `lib/worktree-sweep.mjs` | HOI-53 m1: sweep worktree room hết việc sau ticket done-flip | (không deps nội bộ) |
| L1 | `lib/autonomy-cron-loop.mjs` | HOI-25 S1: cron loop in-process — wire decideTick vào tick 2s | autonomy-cron-decide |
| L1 | `lib/autonomy-linear-sync.mjs` | HOI-46 B3: Linear sync ngược — ticket done → set issue Done + comment | orca-cli-bin |
| L1 | `lib/linear-state.mjs` | HOI-46 B3: Linear sync ngược — claim/done ticket DB → Linear status | orca-cli-bin |
| L2 | `lib/ticket-recycle.mjs` | HOI-45 p3: recycle bin — cancel/reopen ticket 2 chiều DB + Linear | orca-cli-bin, team-db |
| L2 | `lib/autonomy-captain.mjs` | policy [PLAN] tự duyệt + tin room ticket/blocked + recordDispatchFail attempts→blocked | team-db |
| L2 | `lib/autonomy-pr.mjs` | PR pipeline: review→pr_open + pr_url, fail-safe blocked, giám sát merged→done (KHÔNG auto-merge) | team-db |
| L0 | `lib/setup-workspace-symlinks.mjs` | symlink workspace cho room | (không deps nội bộ) |
| L0 | `lib/team-rooms-worktree-sync.mjs` | sync rooms ↔ worktree | (không deps nội bộ) |
| L1 | `lib/team-db.mjs` | team-chat.db SQLite (initTeamDb WAL + migrations; upsertWorker/tailMessages) | claude-root, team-db-schema |
| L0 | `lib/team-db-schema.mjs` | DDL migrations (MIGRATIONS array) — thuần chuỗi SQL | (không deps nội bộ) |
| L0 | `lib/conformance-asserts.mjs` | 5 assert conformance (canonical path/CLI parity/run-ownership/schema pairs/orphan DAG) | (không deps nội bộ) |
| L2 | `lib/context-bundle.mjs` | context.bundle — startup pack 1 call (room/dag/checkpoint/lessons/docs) | claude-root, team-db |
| L1 | `lib/kit-drift.mjs` | kit drift check | claude-root |
| L4 | `lib/kit-first-run.mjs` | first-run install gate | kit-bins |
| L1 | `lib/migration-checklist.mjs` | migration checklist verify | team-db-schema |
| L0 | `lib/snooze.mjs` | snooze helper | (không deps nội bộ) |
| L0 | `lib/autonomy-signals.mjs` | signals thuần | (không deps nội bộ) |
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
- Rehash: thay đổi `kit/` phải update kitHash `kit/kit.json` — cùng commit (husky `kit-rehash-check`).
- BUILTIN-ONLY (22/11): plugin `wakii.team-chat` đã retire — runtime team-chat sống ở `src/main/team-chat`; kit này chỉ là lib/bin/skills phía kit. Không còn entry `bundled-plugins.json`.

## Bug-class đã chấm dứt (bối cảnh)

- Shadow `const orcaBin` (2 lần lịch sử): local const đè function module-level → Layer-2 respawn nổ im. Guard: plugin-shadow-audit.
- Bare `orcaBin` truyền vào `execFileCb` (watchWorkers + heartbeat — fix FI-98 task 3): resolve binary qua `orcaBin()` tường minh, không truyền bare identifier.

## Still open (feature wakii.yaml team-chat)

- Panel settings chưa có badge "từ wakii.yaml (read-only)" cho roster do mirrorRoster merge đè (review P2 8/11) — làm sau; hiện yaml thắng per-key nhưng panel không hiển thị nguồn.
