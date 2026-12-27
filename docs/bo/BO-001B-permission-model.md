# BO-001B — Sandbox/tool permission model + resource scope

Worker: bo001b · 2026-12-07 · worktree `feat/bo001b-permission-model` @ e97105980cb
Input: `docs/bo/BO-001A-spawn-inventory.md` (36 spawn path, 7 touchpoint hard-code, gap P1 #7-10) · spec `/tmp/bo001b-spec.md`.
Phạm vi: thiết kế model (doc-only). Thi công gỡ bypass thuộc BO-001C.

Cấu trúc file: §1 kiến trúc · §2 risk tier · §3 tool permission matrix · §4 resource scope enforcement · §5 approval flow · §6 gap closure P1 #7-10 · §7 migration · §8 service layer · §9 test strategy.

---

## §1 Kiến trúc permission model

### 1.1 Năm khối tách bạch

| Khối                 | Vai trò                                                             | Nơi hiện tại gần nhất                                                                                                        |
| -------------------- | ------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| AgentDefinition      | Metadata role (capability, riskTier, resourceScope, approvalPolicy) | `config/team-chat-kit/kit/agents/*.md` frontmatter (32 file, hiện chỉ có `disallowedTools`)                                  |
| ToolPermissionMatrix | Per-agent allow/deny tool + bash prefix                             | `config/team-chat-kit/kit/permission-matrix.md` (10 agent, 3 cột) + `permission-allowlist.json` (allow/deny prefix)          |
| ResourceScope        | Giới hạn 4 trục: path, network, shell, credential                   | rải rác — chưa có chỗ tập trung                                                                                              |
| PolicyEngine         | Ra quyết định `allow / deny / approval_required / unknown`          | chưa tồn tại (hiện chỉ là flag bypass hoặc allowlist settings)                                                               |
| ApprovalWorkflow     | Request → review → grant/revoke + audit                             | `src/main/runtime/orchestration/workers/approvals/terminal-worker-approvals.ts` (2 provider, chưa có entity PermissionGrant) |

### 1.2 Model vs Enforcement

Model (data) và enforcement (runtime) phải tách để 3 lớp spawn (interactive TUI, headless `claude -p`, kit bin ngoài app) đọc cùng một nguồn:

- **Model**: JSON/MD ở kit — load 1 lần, lint-validated (§3.3).
- **Enforcement**: 4 điểm, mỗi điểm chỉ translate model → cơ chế hiệu lực của lớp đó (spawn arg, PTY guard, RPC deny, approval hold). Không điểm nào tự đặt quy tắc riêng.

Lý do: BO-001A §3 gap #9 cho thấy 2 đường worker-start hiện lệch nhau vì mỗi đường tự đọc nguồn riêng (RPC đọc `snapshotCoordinatorChatPermission` — `src/main/runtime/rpc/methods/orchestration/worker/start/chat-permission.ts:17` — vs kit bin hard-code `team-orch:107,125`). 1 model + N translator là cách duy nhất giữ N đường không lệch.

### 1.3 Bốn điểm enforcement

| #   | Điểm                       | Cơ chế                                                                                                              | Hiện trạng                                                                                                                                                                                                                                |
| --- | -------------------------- | ------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| E1  | Spawn-time args            | `--allowedTools` / `--disallowedTools` / env per provider                                                           | có sẵn Claude Code; `workfront-driver:208-209` dùng đúng (run_verify allow Read/Glob/Grep + git-read + vitest prefix, deny push/merge/commit/WebFetch/WebSearch)                                                                          |
| E1b | Spawn-time env             | `YOLO_TUI_AGENT_ENV` (`tui-agent-permissions.ts:51`)                                                                | hiện chỉ mang giá trị bypass (GOOSE_MODE=auto, DSH_PERMISSION_MODE=danger-full-access) — đổi thành mang scope value                                                                                                                       |
| E2  | Runtime PTY guard          | permission-catchup write guard + agent-prompt permission hold                                                       | `src/main/runtime/terminal/input/agent-prompt-permission-hold.ts` (predicate, 1s recheck); write-guard scan: `src/main/runtime/terminal/input/terminal-input-dispatch.ts` (unverified — không grep trúng module guard hoàn chỉnh tại tip) |
| E3  | RPC caller-scope deny      | `denyRpcMethodForCaller`                                                                                            | `src/main/runtime/rpc/callers/rpc-caller-scope.ts:25`                                                                                                                                                                                     |
| E3b | RPC method-permission tier | 8 tier `RpcMethodPermission` + `RUNTIME_DEVICE_GRANTS=['desktop-control']`                                          | `src/main/runtime/rpc/callers/rpc-method-permission.ts:4-14,24-26`                                                                                                                                                                        |
| E4  | Approval holds             | claude-permission-hook-hold (budget 122s) + antigravity-terminal-approval-holds + terminal-worker-approvals (unify) | `src/main/agent-hooks/server/claude-hold.ts:8` (hằng số, read: `claude-permission-hook-hold.ts:8`) · `src/main/runtime/orchestration/workers/approvals/terminal-worker-approvals.ts`                                                      |

Bổ sung: renderer 12 permission path của seed card (`SCOUT-CARD-BO-001-PERMISSION-PATHS.md`) — TCC (macOS), onboarding default, per-agent chat override — là tầng setting hiển thị, không phải enforcement.

### 1.4 PolicyDecision

```ts
type PolicyDecision =
  | { type: 'allow'; tier: RiskTier; grantId?: string }
  | { type: 'deny'; reason: DenyReason } // scope mismatch, tier vượt, grant hết hạn
  | { type: 'approval_required'; ticketId: string } // mở hold E4, gắn ticket
  | { type: 'unknown' } // engine lỗi / matrix thiếu → KHÔNG PHẢI allow
```

**Fail-closed**: `unknown` là deny mặc định. Quy ước trùng `Wakii_Bot_Organization_Architecture_Implementation_Plan.md` §17.4: policy-engine failure → unknown, unknown ≠ allow. Đây là điều kiện bắt buộc cho mọi seam BO-001C sẽ cắm.

### 1.5 Tách 4 khái niệm

| Khái niệm | Trả lời | Ví dụ |
|---|---|---|---|
| Skill | bot có làm được việc không (biết cách) | mason biết viết vitest |
| Capability | bot có tool/rủi ro gì | task-executor có Write |
| Permission | bot được phép dùng capability không (matrix) | task-executor được Write trong worktree |
| Authority | bot có quyền quyết thay ai | captain mới được dispatch worker |

BO-001B chỉ model Permission + Authority (Authorization) — Capability là input từ agent def, Skill là tầng trên (nhiệm vụ).

---

## §2 Risk tier R0-R4

5 tier theo rủi ro hành động. Quy ước: **tier thấp không được leo tier cao** (§9 security test).

| Tier   | Ý nghĩa                          | Agent role (roster hiện có)                                                              | Tools                                                                              | Approval policy                              |
| ------ | -------------------------------- | ---------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- | -------------------------------------------- |
| **R0** | read-only analysis               | code-reviewer, security-audit, spec-critic, plan-critic, phase0-impact-analyst, verifier | Read, Grep, Glob + Bash-read (git log/diff/show/status)                            | never — không cần duyệt, không thể xin       |
| **R1** | write có giới hạn trong worktree | task-executor                                                                            | R0 + Write/Edit/NotebookEdit **trong path scope worktree được giao**               | per-session (dispatch = duyệt 1 lần phạm vi) |
| **R2** | mutation qua CLI fence           | story-medic                                                                              | R0 + Bash qua CLI có fence (story-resume, orca orchestration) — 1 attempt/mutation | per-action                                   |
| **R3** | infrastructure / deploy          | forge                                                                                    | R2 + docker/CI/deploy, network API provider                                        | per-action                                   |
| **R4** | full-access explicit opt-in      | captain (coordinator)                                                                    | không giới hạn tool                                                                | explicit user grant + audit mọi quyết định   |

Ghi chú mapping:

- R0 roster khớp cột 1 bảng `config/team-chat-kit/kit/permission-matrix.md:10-15` (đã deny Edit/Write/NotebookEdit — chỉ thiếu task-executor-worktree R1 và escalation ladder).
- `rollback-fixer`, `designer`, `story-medic` hiện nằm cùng bảng deny (matrix `:16-18`) → tương ứng R0 + Bash-fence R2, chi tiết §3.
- R4 captain: kit def giới `tools: Read, Grep, Glob, Bash` (`config/team-chat-kit/kit/agents/captain.md:7` frontmatter) — captain không tự code; full-access chỉ khi user **explicit** chọn (onboarding `use-onboarding-yolo-permissions.ts` pattern), audit log bắt buộc.
- Yolo setting (mode `yolo` của `AgentPermissionMode` TUI) **không tự nâng tier**: theo captain note (22:39), yolo chỉ mở rộng allowlist **trong tier hiện có** — không bật flag bypass nguyên bóa. Thi công detail ở §6 gap #7.

---

## §3 Tool permission matrix

### 3.1 Source of truth — chọn 1: frontmatter `.md` per-agent

**Quyết định: frontmatter trong `config/team-chat-kit/kit/agents/<agent>.md` là nguồn truth duy nhất.** Lý do:

1. 32 file def đã tồn tại và đã được kit lib đọc frontmatter (`config/org-chat-kit/lib/frontmatter` helper có sẵn).
2. Lint test đã đọc chính các file này (`config/team-chat-kit/tests/agent-def-protocol-tests.mjs:172-201` — gh42-yaml đọc comma-separated `disallowedTools`, gh42-lint assert từng file) — mở rộng schema là đường ngắn nhất.
3. Thêm JSON `permission-matrix-v2.json` sẽ tạo nguồn thứ 3 song song frontmatter + `permission-matrix.md` (bảng hardcode trong lint `:179-201` phải khớp tay với frontmatter — chính là bệnh 2 nguồn của gap #9, nhân đôi).
4. Per-agent file = review/diff per-agent; JSON 1 khối = mọi sửa matrix đụng 1 conflict-surface (bài học upstream-sync battery đã loại `settings.json` tracked vì cùng lý do — `permission-allowlist.json:2` comment).

Hệ quả: `permission-matrix.md` hạ cấp từ "nguồn truth duy nhất" (tự xưng `:1`) thành **bảng tổng hợp derived** để người đọc; lint không còn hardcode bảng mà assert schema frontmatter (§3.3). `permission-allowlist.json` merge vào frontmatter thành `bashAllow`/`bashDeny` rồi deprecate ở Phase 3 (§7).

### 3.2 Định dạng frontmatter v2

Mỗi agent def thêm 4 field (field thiếu → mặc định fail-closed, §5):

```yaml
---
name: task-executor
riskTier: R1 # R0-R4 (§2); thiếu → R0
allowedTools: [Read, Grep, Glob, Bash, Write, Edit, NotebookEdit]
disallowedTools: [] # giữ nguyên cú pháp comma/string hiện hành (gh42-yaml)
resourceScope:
  path: worktree:assigned # none | worktree:assigned | repo-root | host
  network: [linear-api, github-api, npm-registry] # tên domain-group, không URL trần
  bashAllow: ['git diff:*', 'git log:*', 'pnpm vitest:*', 'gh pr view:*']
  bashDeny: ['git push --force:*', 'git push origin wakii-dev:*', 'git add -f:*']
  credentials: [env:LINEAR_TOKEN, env:GITHUB_TOKEN] # env-var ref, cấm secret inline
approvalPolicy: per-session # never | per-session | per-action | explicit-user
---
```

- `bashAllow`/`bashDeny` merge từ `config/team-chat-kit/kit/permission-allowlist.json:4-36` (prefix syntax `git diff:*` giữ nguyên — cùng cú pháp `workfront-driver:208` đang dùng với `--allowedTools "Bash(git diff:*)"`). Riêng `git commit`/`git merge`/`git push` cho phép trong allowlist.json hiện nay chỉ hợp cho task-executor R1+ — tách per-tier, không còn bộ chung.
- `network` là tên nhóm domain, không URL trần: map nhóm → danh sách domain nằm 1 chỗ (ConfigMap-style) để đổi endpoint không sửa 32 file.
- `credentials` chỉ cho phép ref (`env:LINEAR_TOKEN`) — enforcement = dispatch env pass-through whitelist ở E1b; inline secret bị lint từ chối.

### 3.3 Lint (hiện hữu, flip chiều)

`config/team-chat-kit/tests/agent-def-protocol-tests.mjs` (kit tests thật nằm `config/team-chat-kit/tests/`, không phải `kit/tests/`):

- **Bây giờ**: gh42-lint `:179-201` hardcode bảng per-agent rồi assert frontmatter khớp — sửa profile phải sửa 2 nơi (đã được ghi nhận trong `permission-matrix.md:3-6`).
- **v2**: lint đọc frontmatter làm truth, assert schema: `riskTier ∈ R0-R4`; `resourceScope.path ∈ {none, worktree:assigned, repo-root, host}`; `approvalPolicy ∈ {never, per-session, per-action, explicit-user}`; `disallowedTools` tools hợp lệ; `bashDeny` không mâu thuẫn `bashAllow`; `credentials` chỉ chứa ref `env:*`. Lint fail → kit deploy chặn (drift guard kit hiện hành).
- Matrix per-agent (hàng của bảng `permission-matrix.md:10-19`) trở thành fixture assert — nếu giữ bảng derived, thêm 1 test bảng ≠ frontmatter = fail sớm.

---

## §4 Resource scope — enforcement theo 4 trục

Nguyên tắc: matrix khai scope; **mỗi trục enforcement bằng cơ chế thật sự tồn tại ở lớp đó**, không pretend. Trục nào chưa có runtime guard thì nói rõ seam còn thiếu (đầu việc BO-001C).

| Trục           | Model (frontmatter)                        | Enforcement thật tại mỗi lớp                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| -------------- | ------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **path**       | `worktree:assigned` / `repo-root` / `none` | Ràng buộc dispatch: worker-start/team-orch spawn **trong** worktree được giao (worktree tạo trước spawn — 9 path worker-start BO-001A §1). Bash-gap thật: `disallowedTools` là tool-level, không path-level (`permission-matrix.md:21-26` — `sed -i`/redirect/tee/heredoc vẫn ghi được); guard hiện có là **hậu kiểm story-diff-review**. Path-guard runtime E2 chưa verify tồn tại tại tip (`terminal-input-dispatch.ts` — unverified) → seam BO-001C cắm ở E2. |
| **network**    | nhóm domain per agent                      | Deny tool: R0-R2 deny `WebFetch`/`WebSearch` qua E1 (pattern `workfront-driver:209` đang deny đúng 2 tool này). Bash network (`curl`/`wget`) qua `bashDeny` prefix. Per-domain runtime allowlist chưa tồn tại → chỉ model, ghi rõ "chưa enforce runtime".                                                                                                                                                                                                        |
| **shell**      | `bashAllow`/`bashDeny` prefix              | E1 spawn arg: `--allowedTools "Bash(git diff:*)"` (pattern tham chiếu `workfront-driver:208-209`); merge vào `.claude/settings.local.json` main-checkout root theo comment `permission-allowlist.json:2` (worktree session resolve settings về root). PTY runtime: E2 guard cho phép chặn dòng lệnh gõ vào pane (hiện chỉ predicate permission-hold — `agent-prompt-permission-hold.ts`).                                                                        |
| **credential** | ref `env:*`                                | E1b spawn env whitelist: chỉ pass env được khai trong `credentials`; env khác không xuống process con. Thay giá trị E1b hiện mang (`YOLO_TUI_AGENT_ENV` bypass — `tui-agent-permissions.ts:51`) bằng scope value. Audit mọi grant dùng credential.                                                                                                                                                                                                               |

Chi tiết per-tier path scope:

- **R0** `none` — read-only: không cần path scope, ghi được gì cũng không được phép (E1 deny Write/Edit).
- **R1** `worktree:assigned` — task-executor: path scope = worktree do dispatch giao; hậu kiểm story-diff-review (`permission-matrix.md:19` cột task-executor đã nói đúng mechanism này).
- **R2** `worktree:assigned` + CLI fence — story-medic: mutation chỉ qua CLI có fence (`story-resume`, `orca orchestration` — matrix `:17`).
- **R4** `repo-root`/`host` — captain: điều phối đa worktree (kit captain def `tools: Read, Grep, Glob, Bash` `config/team-chat-kit/kit/agents/captain.md:7`).

---

## §5 Approval flow + fail-closed

### 5.1 PolicyEngine evaluate

Đầu vào: `(agentId, tool | command, resource, sessionScope)`. Đầu ra: `PolicyDecision` (§1.4). Thứ tự đánh:

1. agent không có def / frontmatter parse fail → **unknown** (= deny).
2. tool ∈ `disallowedTools` → **deny** (scope-mismatch).
3. tier của action > `riskTier` → **deny** (tier-exceed).
4. path/network/bash ngoài `resourceScope` → **deny** (scope-mismatch).
5. `approvalPolicy` yêu cầu duyệt và chưa có grant sống → **approval_required** (gắn `ticketId`).
6. còn lại → **allow** (kèm `tier`, `grantId` nếu cấp qua approval).

**unknown ≠ allow — fail-closed** (captain note 22:39, khớp plan §17.4): engine lỗi, matrix thiếu, frontmatter hỏng → deny. Đây khác hiện trạng degrade fail-open đã chấp nhận ở `permission-matrix.md:29-33` (Claude Code cũ bỏ qua `disallowedTools` — fail-open); v2 không mở rộng fail-open đó: field thiếu trong frontmatter → mặc **R0 + scope none** (thấp nhất), không mặc full tool.

### 5.2 Approval workflow (tái dụng hold có sẵn)

`approval_required` → mở hold E4 — tái dụng 3 hold hiện hữu (`terminal-worker-approval-hold.ts`, `antigravity-terminal-approval-holds.ts`, `terminal-worker-approvals.ts` unify) + budget `CLAUDE_PERMISSION_HOLD_BUDGET_MS = 122_000` (`src/main/agent-hooks/server/claude-permission-hook-hold.ts:8`):

1. Engine tạo request gắn `ticketId` → notify captain room (team-chat) + owner nếu R3/R4.
2. Captain/user review → grant (PermissionGrant) hoặc deny.
3. **Timeout 122s hết budget → deny** (không auto-allow) — agent nhận BLOCKED, escape theo cột escape của matrix (coordinator re-dispatch hoặc user explicit, `permission-matrix.md:10-19`).

PermissionGrant (entity mới, thêm vào 5 khối §1.1):

```ts
type PermissionGrant = {
  grantId: string
  botId: string // hoặc roleRef ('role:task-executor')
  capabilityId: string // 'Write' | 'Bash:git push' | 'network:github-api' …
  scope: string // worktree path / domain group / command prefix
  grantedBy: string // captain | user:<id>
  expiresAt: number // hết hạn → deny ở bước 5.1.5
}
```

Store: team-chat DB (mutation qua bin fence — không ghi tay). `expiresAt` bắt buộc; grant vĩnh viễn không hợp lệ.

### 5.3 Audit

Mọi decision không phải `allow` + mọi grant/deny tạo/xoá → 1 dòng events (đã có surface read-only `events_log`). Field: actor, agentId, resource, scope, tier, outcome, timestamp. Renderer không cần thay đổi — đọc cùng event stream.

---

## §6 Gap closure P1 (BO-001A §3 #7-10)

| #   | Gap (file:line hiện trạng)                                                                                                                                              | Seam thiết kế                                                                                                                                                                                                                                                                                                                                                                                                          | Enforce ở           |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------- |
| 7   | `YOLO_TUI_AGENT_ARGS`/`YOLO_TUI_AGENT_ENV` (`src/shared/agent-launch/permissions/tui-agent-permissions.ts:16,51`) — 1 công tắc Yolo phóng flag bypass cho ~30 TUI agent | Giữ bảng map (đúng chỗ, đúng chức năng per-provider) nhưng **đổi giá trị**: yolo setting → mở rộng tool-list **theo tier của agent** (R0: no-op vì đã read-only; R1: + Write/Edit scoped; R4 mới tương đương flag full). Không giá trị nào trong bảng còn là blanket bypass flag khi mode < full-access. `full-access` (chat permission choice) vẫn ra flag thật — nhưng qua E4 approval + audit (user chọn explicit). | E1/E1b              |
| 8   | `team-worker-split:201` đã có scoped `--disallowedTools Write,Edit,NotebookEdit` cho `WAKII_BOT_NO_WRITE=1` (default OFF)                                               | Chuẩn hóa: **default ON** (fail-closed); mọi kit bin spawn dùng scoped tools từ frontmatter v2 làm default; bypass chỉ khi setting nói rõ + audit. Provider không hỗ trợ flag → giữ warning "CHƯA có rào ghi" hiện có (`team-worker-split:200-203`) thành **refuse spawn** cho tier R0-R2.                                                                                                                             | E1 (kit bins)       |
| 9   | 2 đường worker-start lệch: RPC inherit coordinator mode (`worker-chat-permission.ts:17`) vs kit bin hard-code bypass (`team-orch:107,125`)                              | 1 logic 2 skin: tách mode-resolve thành shared module; in-app RPC gọi trực tiếp; kit bin gọi qua subcommand `orca worker permission-mode --session <id>` (story-launch đã có tiền lệ đọc profile JSON `:484-511` — nhưng JSON đó là setting, mode logic vẫn phải về 1 hàm). Kit bin KHÔNG còn nhánh hard-code flag.                                                                                                    | E1 (kit) + E1 (RPC) |
| 10  | ACP full-access maps rải 4 spec: devin `:44-45` `'bypass'`, copilot `:53-55` `'on'`, qwen-code `:45-46` `'yolo'`, codebuddy `:49-54` `'fullAccess'`                     | 1 bảng tập trung `permission-mode-map` (mở rộng `agent-chat-permission-mode.ts` hoặc file mới cạnh nó trong `src/shared/agent-launch/permissions/`): per-provider × per-mode → giá trị flag + **giá trị scoped cho mode thấp hơn** (hiện mode < full-access mỗi spec tự quyết). 4 spec file import bảng.                                                                                                               | E1 (headless)       |

Ghi chú: gap #7 là captain lưu ý (c) — yolo mở rộng allowlist theo tier, không blanket flag; bảng trên encode đúng nghĩa đó.

---

## §7 Migration

- **Phase 1 — data**: thêm `riskTier`/`resourceScope`/`approvalPolicy` vào frontmatter 10 agent def trong matrix (matrix.md:10-19 roster). Backward-compat: field thiếu = R0 + scope none (fail-closed, §5.1). Flip lint theo §3.3. Đụng `config/team-chat-kit/kit/**` → **rehash fingerprint + kitHash trong kit.json** (ruling 22/09) — không rehash = kit drift guard chặn deploy.
- **Phase 2 — extend roster**: 32 kit agent def còn lại (captain, captain-rai, mason + các def khác). **Roster thực tế**: smith/weaver/scout/warden KHÔNG tồn tại trong `config/team-chat-kit/kit/agents/` (grep exit 1 tại tip) — các tên này là user-level `~/.claude/agents/*.md` + team-chat seat. Quyết định Phase 2: giữ 2 tầng (user-level def cho seat ngoài kit, kit def cho story team) nhưng **schema frontmatter v2 áp cho cả 2** — user-level def cũng có frontmatter cùng parser, chỉ khác nơi deploy.
- **Phase 3 — deprecate**: xoá giá trị bypass trong `YOLO_TUI_AGENT_ARGS` (giữ bảng làm tier-map, §6 #7); deprecate `permission-allowlist.json` (đã merge frontmatter) + `permission-matrix.md` hạ cấp derived (§3.1); `agentDefaultArgs` bypass trong story-launch/workfront-driver đổi qua mode-resolve shared (#9).
- **Dry-run report**: script (kit bin) in ra: agents affected, tier before/after, scope before/after, danh sách command bị đổi màu (allow→deny) — không mutate gì; captain review trước Phase 3.
- **Rollback**: v1 (`permission-matrix.md` + `permission-allowlist.json`) giữ nguyên alongside 1 release sau Phase 3 — revert = xoá field frontmatter v2 + revert lint; fail-closed mặc định không phá runtime cũ.

---

## §8 Service layer

3 service (đặt `src/main/runtime/orchestration/permissions/`, cùng khu approvals hiện có):

- **PermissionService** — `getMatrix(agentId)` (đọc frontmatter, cache load 1 lần + re-load khi kit hash đổi); `evaluate(agentId, action)` → `PolicyDecision`; single mutation entry point: mọi sửa matrix qua 1 bin (edit + lint + rehash cùng flow — không edit tay 2 nơi).
- **ResourceScopeService** — `resolveScope(agentId, session)` → scope hiệu lực (kể cả worktree path của session); `validatePath(scope, path)`; `validateNetwork(scope, domainGroup)`. Pure function, test được không cần DB.
- **ApprovalService** — `createRequest(decision, ticketId)`; `reviewRequest(grantId, approve|deny)`; `listPending()`; `auditLog(query)`. Grant lifecycle + `expiresAt` sweep.

Mutation duy nhất qua bin giữ fence/fail-loud (quy ước MCP instructions team-chat: mutation luôn qua CLI). Audit tự động ở ApprovalService — caller không gọi tay.

---

## §9 Test strategy (khớp plan §17.4)

- **Unit**: lint schema (§3.3 — field thiếu → R0, credential phải `env:*`, bashAllow/Deny không giao); `validatePath`/`validateNetwork` (worktree-bound vs repo-root vs none); tier enforcement qua `evaluate` (R0 + Write → deny); grant hết hạn → deny; **timeout 122s → deny, không auto-allow**.
- **Integration**: spawn với matrix args → E1 tool denial quan sát được (pattern `workfront-driver:199-209` đã chứng minh pattern hoạt động thật); approval flow e2e: `approval_required` → hold mở → grant → allow / hết budget → deny + BLOCKED.
- **Migration**: dry-run report snapshot test (roster + tier before/after cố định); rollback verify (v1 files còn sống, v2 field xoá → lint vẫn pass vì mặc R0).
- **Security (bắt buộc — plan §17.4)**: privilege escalation (R0 agent + yolo setting → vẫn không có Write — test gap #7 seam); scope confusion (worktree A path trong worktree B → deny); expired grant sweep; unauthorized dispatch (worker tự worker-start → E3 caller-scope `rpc-caller-scope.ts:25` deny).

Giới hạn công khai (không bịa): path-guard runtime E2 và per-domain network allowlist **chưa tồn tại tại tip** — §4 ghi rõ seam còn thiếu; hai thứ đó là việc thi công của BO-001C, doc này chỉ chốt model + điểm cắm.
</content>
