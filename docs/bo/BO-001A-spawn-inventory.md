# BO-001A — Inventory spawn paths + bypass touchpoints

Scout: bo001a · 2026-12-07 · worktree `feat/bo001a-spawn-inventory` @ 6db0701df5f
Input cho BO-001B (sandbox/tool permission model) và BO-001C (remove blanket bypass).

Phân loại bypass dùng xuyên suốt:

- **Lớp A — hard-code vô điều kiện**: flag bypass nhúng cứng trong lệnh spawn, không qua seam authorization nào.
- **Lớp B — setting-driven**: bypass chỉ xảy ra khi user chọn mode (`full-access` / Yolo / `agentDefaultArgs`), seam = tầng setting.
- **Lớp C — detect/policy-only**: code chỉ nhận diện hoặc chặn flag bypass, không tự spawn bypass.

---

## §1 Spawn path map — 5 lớp

| Lớp | Tên path | File:line | Trigger | Agent/provider | Permission mode mặc định |
|---|---|---|---|---|---|
| cron | Cron v1 headless captain spawn | `src/main/team-chat/team-chat-worker-cron.ts:72,123` | Cron tick có ticket chưa terminal cao nhất | `claude -p` headless | **bypass hard-code (A)** — `--dangerously-skip-permissions` |
| cron | Cron prompt auto-approve | `src/main/team-chat/team-chat-worker-cron.ts:98` | Prompt cho headless captain | claude | Prompt ghi "tự động ĐÃ DUYỆT, không cần hỏi" (A) |
| cron | Cron v2 bot handoff | `src/main/team-chat/team-chat-worker-cron.ts:171,188,272-273` | Bot seat online → @mention; offline → fallback v1 spawn | bot seat (headless claude) | Bot mention không spawn; fallback = bypass (A) |
| cron | Autonomy builtin host + double-spawn guard | `src/main/team-chat/team-chat-worker-autonomy.ts:9-12` | Worker tick builtin (KV claim keys) | không spawn trực tiếp | — (router + claim) |
| cron | Cron loop caller | `src/main/team-chat/lib/autonomy-cron-loop.mjs` | Loop gọi decide/spawn | không spawn trực tiếp | — |
| cron | Cron decide (eligible tickets) | `src/main/team-chat/lib/autonomy-cron-decide.mjs:6,52` | Chọn ticket eligible | không spawn trực tiếp | — |
| cron | Kit autonomy cron run (ngoài app) | `config/team-chat-kit/kit/bin/autonomy-cron-run.sh:192` | Kit cron chạy ngoài Electron | `claude -p` | **bypass hard-code (A)** |
| cron | Captain respawn | `src/main/team-chat/team-chat-worker-captain-respawn-section.ts:62` | Captain session chết | `claude --resume <id>` | **bypass hard-code (A)** |
| handoff | Autonomy handoff text helpers | `src/main/team-chat/lib/autonomy-handoff.mjs:1,9,19` | Bot-driven handoff (SLICE 2) | text only; fallback v1 qua `ORCA_AUTONOMY_V1_SPAWN=1` | fallback = bypass (A) |
| handoff | Server-owned worker reader | `src/main/bots/bot-work-server-owned-worker.ts:1,40` | `worker-start --on <env>` remote records | read-only DB, không spawn | — |
| handoff | Dispatch lineage facts | `src/main/bots/bot-item-dispatch-facts.ts:17,23` | Provenance `worker-start --item` | read-only DB, không spawn | — |
| worker-start | team-orch worker-start command | `config/team-chat-kit/kit/bin/team-orch:508` (claude cmd `:107,125,127`) | Captain dispatch worker | claude / codex / gemini / cursor | **claude: bypass hard-code (A)** — `claude --dangerously-skip-permissions` |
| worker-start | team-orch dispatch bọc spawn | `config/team-chat-kit/kit/bin/team-orch:453-457` | Dispatch protocol quanh worker-start | như trên | như trên (A) |
| worker-start | Provider catalog cho phép | `config/team-chat-kit/kit/bin/team-orch:79-86` | Refuse provider lạ | builtin + wakii.yaml | (cổng danh sách provider, không phải permission seam) |
| worker-start | team-captain-spawn | `config/team-chat-kit/kit/bin/team-captain-spawn:41-86` | Captain mới + brief captain.md | claude theo `--provider` (2 tầng CEO 9/11) | không thấy flag bypass trong scan — theo command provider |
| worker-start | team-worker-split | `config/team-chat-kit/kit/bin/team-worker-split:157,182,201` | Split pane worker từ pane có sẵn | `P_CMD` từ roster/defaultProvider (`:36-40`) | Scoped: `--disallowedTools Write,Edit,NotebookEdit` cho bot no-write (`:201`) — không bypass |
| worker-start | MCP dispatch_worker tool | `config/team-chat-kit/kit/bin/team-chat-mcp-server:725` | Captain role gọi qua MCP | wraps CLI worker-start | inherit worker-start (A với claude) |
| worker-start | Server-side worker-start RPC | `src/main/runtime/rpc/methods/orchestration/worker/start/worker-chat-permission.ts` | RPC orchestration worker start | — | **inherit coordinator chat permission — KHÔNG blanket bypass (B, tốt)** |
| worker-start | workfront-driver spawn | `config/team-chat-kit/kit/bin/workfront-driver:214-246` | Workfront driver | `claude -p` headless khi Yolo; Manual → pane visible | setting `agentDefaultArgs` (B) |
| worker-start | story-launch SF executor | `config/team-chat-kit/kit/bin/story-launch:484-511` | Launch SF story | claude | Yolo → bypass args; Manual → acceptEdits (B); `run_verify` (~`:200`) scoped `--allowedTools`/`--disallowedTools` không bypass — **pattern tham chiếu cho BO-001B** |
| interactive | Typed-line shell launch | `src/main/runtime/terminal/launch/agent-launch-typed-line-shell.ts` | User mở terminal agent | per-provider TUI | File sạch permission — args đến từ tầng `src/shared/agent-launch` |
| interactive | Agent launch scope runtime | `src/main/runtime/terminal/launch/agent-launch-scope-runtime.ts` | Scope runtime khi launch | — | sạch permission (scan không hit) |
| interactive | Terminal startup glue | `src/main/runtime/terminal/launch/runtime-agent-terminal-startup.ts` | Startup agent terminal | — | sạch permission (scan không hit) |
| interactive | YOLO TUI args map | `src/shared/agent-launch/permissions/tui-agent-permissions.ts:16` | `AgentPermissionMode=yolo` (setting) | ~30 TUI agent (claude/codebuddy/codex/grok/devin/goose/dsh…) | **bypass flag/env per agent (B)** — `YOLO_TUI_AGENT_ARGS` + `YOLO_TUI_AGENT_ENV` |
| interactive | Chat permission modes | `src/shared/agent-launch/permissions/agent-chat-permission-mode.ts` | Setting chat | — | `ask|accept-edits|auto|full-access` (B) |
| interactive | Agent-teams service | `src/main/runtime/terminal/agent-teams/claude-agent-teams-service.ts` | Team lead spawn teammates | claude | sạch bypass (scan không hit) |
| interactive | Agent-teams tmux dispatcher | `src/main/runtime/terminal/agent-teams/claude-agent-teams-tmux-dispatcher.ts` | Dispatch pane tmux | claude | sạch bypass (scan không hit) |
| headless | Claude structured launch options | `src/main/claude/structured/launch/claude-structured-permission-options.ts:33` | Chat mode `full-access` | claude SDK | **bypass (B)** — `extraArgs['dangerously-skip-permissions']` |
| headless | Antigravity ACP host probe | `src/main/antigravity/antigravity-host-acp.ts:30,177` | Khởi động ACP probe | antigravity | **bypass vô điều kiện (A)** — `AGY_SKIP_PERMISSIONS_FLAG` luôn trong args probe; fullAccess riêng `:152` |
| headless | Devin ACP spec | `src/main/devin/devin-acp-launch-spec.ts:44-45` | full-access | devin | `'bypass'` (B) |
| headless | Droid ACP spec | `src/main/droid/droid-acp-launch-spec.ts:27,40-41` | full-access | droid | `auto-high`, không flag bypass (B) |
| headless | Copilot ACP spec | `src/main/copilot/copilot-acp-launch-spec.ts:53-55` | full-access | copilot | `'on'` (B) |
| headless | Qwen-code ACP spec | `src/main/qwen-code/qwen-code-acp-launch-spec.ts:45-46` | full-access | qwen-code | `'yolo'` (B) |
| headless | Codebuddy ACP spec | `src/main/codebuddy/codebuddy-acp-launch-spec.ts:49-54` | full-access | codebuddy | `'fullAccess'` (B) |
| headless | Mimo/Cursor/Kilo ACP specs | `src/main/mimo/mimo-acp-launch-spec.ts:27`, `src/main/cursor/cursor-acp-launch-spec.ts:27`, `src/main/kilo/kilo-acp-launch-spec.ts:16` | full-access | mimo/cursor/kilo | approve individually — không flag bypass (B) |
| headless | Codex structured launch args | `src/main/codex/structured/launch/codex-structured-launch-args.ts:34` | Launch args | codex | `DROPPED_SWITCHES` lọc bỏ flag bypass (C) |
| headless | Opencode text task input | `src/main/opencode/text-tasks/opencode-text-task-input.ts:44` | Parse flags | opencode | nhận diện `dangerously-skip-permissions` (C) |
| headless | Claude relay kept-mode | `src/main/claude/relay/claude-relay-kept-mode.ts:33` | Relay keep note | claude | detect bypass flag (C) |
| kit | Story preflight bypass detect | `config/team-chat-kit/kit/bin/story-preflight:174-205` | Preflight check | — | detect process bypass vs setting (C) |
| kit | Story resume bare-shell | `config/team-chat-kit/kit/bin/story-resume:293,306` | Resume story session | `claude --dangerously-skip-permissions` | **bypass hard-code (A)** |

Tổng: **36 path** qua 5 lớp (cron 8, handoff 3, worker-start 9, interactive 8, headless/kit 8). Ghi chú spec-named `src/main/runtime/agent-teams/` không tồn tại — path thật là `src/main/runtime/terminal/agent-teams/`.

---

## §2 Bypass / trust touchpoints

Grep 8 pattern (`bypassPermissions|dangerouslySkipPermissions|--dangerously|full-access|yolo|skipPermission|permissionMode|approvalPolicy`) trong `src/main/` + `src/shared/` + `config/team-chat-kit/`: **1212 dòng khớp**, trong đó `dangerously-skip-permissions`: **107 dòng**, `bypassPermissions`: 66, `full-access`: 282, `yolo`: 103, `permissionMode`: 684, `approvalPolicy`: 11.

### A. Hard-code vô điều kiện — KHÔNG qua seam (P0 cho BO-001C)

| File:line | Cờ/mode | Rủi ro | Lớp spawn dùng |
|---|---|---|---|
| `src/main/team-chat/team-chat-worker-cron.ts:123` | `--dangerously-skip-permissions` | Cron tự spawn captain full-quyền không ai duyệt | cron |
| `src/main/team-chat/team-chat-worker-cron.ts:98` | Prompt "tự động ĐÃ DUYỆT" | Agent được bảo mọi việc đã duyệt → không hỏi thêm | cron |
| `src/main/team-chat/team-chat-worker-captain-respawn-section.ts:62` | `claude --resume … --dangerously-skip-permissions` | Respawn captain bỏ qua mọi permission | cron |
| `src/main/antigravity/antigravity-host-acp.ts:177` | `args: ['acp', AGY_SKIP_PERMISSIONS_FLAG]` (flag định nghĩa `:30`) | Probe ACP khởi động luôn bypass, kể cả user không chọn full-access (fullAccess riêng ở `:152`) | headless |
| `config/team-chat-kit/kit/bin/team-orch:107,125` | `claude --dangerously-skip-permissions` (+ `--plugin-dir` variant) | Mọi worker-start claude qua kit bypass | worker-start |
| `config/team-chat-kit/kit/bin/story-resume:293,306` | `claude --dangerously-skip-permissions` | Resume session bypass trên bare shell | kit |
| `config/team-chat-kit/kit/bin/autonomy-cron-run.sh:192` | `claude -p --dangerously-skip-permissions` | Cron ngoài app bypass | cron/kit |

### B. Setting-driven — seam ở tầng setting (rà với BO-001B)

| File:line | Cờ/mode | Rủi ro | Lớp spawn dùng |
|---|---|---|---|
| `src/shared/agent-launch/permissions/tui-agent-permissions.ts:16` | `YOLO_TUI_AGENT_ARGS` (~30 agent) + `YOLO_TUI_AGENT_ENV` (GOOSE_MODE=auto, DSH_PERMISSION_MODE=danger-full-access…) | Một công tắc Yolo phóng bypass cho ~30 provider khác nhau, mỗi provider cờ khác nhau — khó audit | interactive |
| `src/main/claude/structured/launch/claude-structured-permission-options.ts:33` | full-access → `extraArgs['dangerously-skip-permissions']` | Chat mode full-access = bypass SDK | headless/interactive |
| `config/team-chat-kit/kit/bin/story-launch:484-511` | đọc `settings.agentDefaultArgs`; Yolo → bypass, Manual → acceptEdits | setting lan vào kit bin; nhưng `run_verify` dùng scoped tools — mẫu tốt | worker-start/kit |
| `config/team-chat-kit/kit/bin/workfront-driver:214-246` | `agentDefaultArgs` + `agent_perm_is_yolo` → headless bypass | Yolo lan sang headless `-p` | worker-start/kit |
| ACP `permissionModeConfig` full-access maps: devin `:45` `'bypass'`, copilot `:55` `'on'`, qwen-code `:46` `'yolo'`, codebuddy `:54` `'fullAccess'` | full-access → flag riêng từng provider | User một công tắc → 4 provider vào mode bypass riêng của chúng | headless |
| `src/main/runtime/rpc/methods/orchestration/worker/start/worker-chat-permission.ts` | `snapshotCoordinatorChatPermission` | Worker-start inherit mode coordinator — đúng hướng, nhưng kit bins bypass đường này (xem §3) | worker-start |

### C. Detect / policy-only (không tự bypass)

| File:line | Cờ/mode | Vai trò | Lớp spawn dùng |
|---|---|---|---|
| `config/team-chat-kit/kit/bin/story-preflight:174-205` | detect process bypass vs setting | Cảnh báo lệch setting | kit |
| `src/main/claude/relay/claude-relay-kept-mode.ts:33` | detect bypass flag | Note giữ mode khi relay | headless |
| `src/main/codex/structured/launch/codex-structured-launch-args.ts:34` | `DROPPED_SWITCHES` | Lọc bỏ flag bypass khỏi args | headless |
| `src/main/opencode/text-tasks/opencode-text-task-input.ts:44` | parse bypass flag | Nhận diện flag trong input | headless |

### D. Tích hợp seed card `SCOUT-CARD-BO-001-PERMISSION-PATHS.md` (12 permission paths)

Seed card nằm ở repo root (untracked, không có trong worktree). Đã verify từng path tồn tại tại worktree tip:

| File:line | Path | Loại |
|---|---|---|
| `src/main/runtime/orchestration/db/database-file-permissions.ts:6` (import tại `orchestration-db.ts`) | DB file hardening (0o600 theo seed) | policy |
| `src/main/runtime/rpc/callers/rpc-method-permission.ts:1` | RPC permission 7 tiers | policy |
| `src/main/runtime/rpc/callers/rpc-caller-scope.ts:25` | `denyRpcMethodForCaller` caller scope | policy |
| `src/main/runtime/orchestration/workers/approvals/terminal-worker-approval-hold.ts:1` | Claude approval hold (budget 122s) | hold |
| `src/main/runtime/orchestration/workers/approvals/antigravity-terminal-approval-holds.ts:1` | Antigravity approval holds | hold |
| `src/main/runtime/orchestration/workers/approvals/terminal-worker-approvals.ts:1` | Unified approvals wiring | hold |
| `src/main/runtime/terminal/input/agent-prompt-permission-hold.ts:1` | Agent prompt permission hold | hold |
| `src/main/agent-hooks/server/claude-permission-hook-hold.ts:8` | `CLAUDE_PERMISSION_HOLD_BUDGET_MS = 122_000` | hold |
| PTY write guard — seed không nêu file; scan gợi ý `src/main/runtime/terminal/input/terminal-input-dispatch.ts` (unverified chính xác) | PTY write guard | guard |
| `src/renderer/src/components/settings/developer-permissions/DeveloperPermissionsPane.tsx` | Renderer TCC 8 categories | UI |
| `src/renderer/src/components/onboarding/use-onboarding-yolo-permissions.ts` | Onboarding yolo defaults | UI/setting |
| `src/renderer/src/components/settings/chat/use-chat-permission-settings.ts` | Per-agent chat overrides | UI/setting |

Đối chiếu claim seed "No implicit blanket trust": **chưa đúng ở lớp cron + kit bin + antigravity probe** — §2A là bằng chứng ngược (7 touchpoint hard-code). Các hold/tier của seed phủ tầng RPC/approval runtime, KHÔNG phủ đường spawn headless.

---

## §3 Gap list cho BO-001B / BO-001C

### P0 — bỏ blanket bypass (BO-001C)

1. **Cron v1 spawn** `team-chat-worker-cron.ts:123` — seam: trước `execFileCb`, yêu cầu claim ticket đã qua gate/DB flag authorize (kv claim đã có ở `team-chat-worker-autonomy.ts:9-12` — móc seam vào sau claim).
2. **Cron prompt auto-approve** `team-chat-worker-cron.ts:98` — seam: đổi prompt tuyên bố "đã duyệt" thành nêu đúng mode permission của session.
3. **Captain respawn** `team-chat-worker-captain-respawn-section.ts:62` — seam: đọc `snapshotCoordinatorChatPermission` (pattern `worker-chat-permission.ts`) thay vì hard-code flag.
4. **team-orch worker-start** `team-orch:107,125` — seam: đọc mode từ setting/roster như `story-launch:484-511` thay vì hard-code; mặc định không bypass khi setting không nói gì.
5. **Antigravity probe** `antigravity-host-acp.ts:177` — seam: probe `acp` initialization không cần bypass flag; chỉ thêm flag khi user chọn full-access (`:152` đã có điều kiện — gỡ flag khỏi probe mặc định).
6. **story-resume** `story-resume:293,306` + **autonomy-cron-run.sh:192** — seam: cùng mẫu story-launch (đọc `agentDefaultArgs`, mặc định scoped tools).

### P1 — sandbox/tool model (BO-001B)

7. **YOLO_TUI_AGENT_ARGS** `tui-agent-permissions.ts:16` — seam chèn: bảng per-agent scoped allowlist thay cho flag bypass nguyên bóa; tham chiếu `story-launch` `run_verify` (`--allowedTools`/`--disallowedTools`).
8. **team-worker-split** đã có mẫu scoped (`--disallowedTools` `:201`) — chuẩn hóa: mọi kit bin spawn dùng bộ scoped tools này làm default, bypass chỉ khi setting nói rõ.
9. **worker-start 2 đường lệch**: RPC server-side inherit coordinator mode (đúng) vs kit bin hard-code bypass (sai) — seam: kit bin đọc cùng nguồn mode với RPC (`worker-chat-permission.ts`) để 1 nguồn sự thật.
10. **ACP full-access maps** (devin/copilot/qwen/codebuddy) — seam: ánh xạ `full-access` qua 1 bảng tập trung (mở rộng `agent-chat-permission-mode.ts`) thay vì rải `permissionModeConfig` per-spec.

### Ghi nhận dương (giữ nguyên)

- `story-launch run_verify` scoped tools không bypass — mẫu BO-001B.
- `team-worker-split` `--disallowedTools` cho bot no-write.
- RPC 7 tiers + caller scope + approval holds (seed) — nền tốt cho seam authorization tầng runtime.

---

## Phụ lục — bằng chứng grep

Lệnh: `rg -n --fixed-strings "<pattern>" src/main src/shared config/team-chat-kit` (worktree tip 6db0701df5f):

| Pattern | Số dòng khớp |
|---|---|
| `dangerously-skip-permissions` | 107 |
| `bypassPermissions` | 66 |
| `full-access` | 282 |
| `yolo` | 103 |
| `permissionMode` | 684 |
| `approvalPolicy` | 11 |
| Tổng 8-pattern (regex hỗn hợp) | 1212 |

Số path: §1 liệt kê 36 path; §2 gom 7 hard-code (A) + 6 setting-driven (B) + 4 detect (C) + 12 seed paths.
