# Scout Card: BO-001 — Inventory Permission Paths in Runtime

**Role**: scout (read-only recon) | **Room**: #orca | **Worktree**: /tmp/wt/orca | **Time-box**: 10 min

---

## Summary

Found **12 distinct permission paths** across main process + renderer. No single "blanket trust" — each has explicit grant/deny logic. Two approval providers (Claude hook / Antigravity screen) with separate state machines. Renderer surfaces macOS TCC, onboarding defaults, per-agent chat permissions.

---

## Permission Paths Inventory (Main Process)

| #   | Path                                       | File:Line                                                                                      | Type      | Grant/Deny Logic                                                                                                                 |
| --- | ------------------------------------------ | ---------------------------------------------------------------------------------------------- | --------- | -------------------------------------------------------------------------------------------------------------------------------- |
| 1   | **DB file hardening**                      | `src/main/runtime/orchestration/db/database-file-permissions.ts:1` → `orchestration-db.ts:236` | FS perms  | Enforces `0o600` on SQLite DB/WAL/SHM at open                                                                                    |
| 2   | **RPC method permissions** (7 tiers)       | `src/main/runtime/rpc/callers/rpc-method-permission.ts:1`                                      | RPC scope | `workspace`, `desktop-control`, `accounts-admin`, `settings-write`, `skills-admin`, `pairing-admin`, `host-admin`, `device-self` |
| 3   | **RPC caller scope enforcement**           | `src/main/runtime/rpc/callers/rpc-caller-scope.ts:25`                                          | RPC scope | `denyRpcMethodForCaller()` — owner=allow all; mobile=allowlist; runtime-paired=grants + standard set                             |
| 4   | **Worker approval — Claude provider**      | `src/main/runtime/orchestration/workers/approvals/terminal-worker-approval-hold.ts:1`          | Approval  | Hook-based, 122s budget, HTTP long-poll via `claude-permission-hook-hold.ts`                                                     |
| 5   | **Worker approval — Antigravity provider** | `src/main/runtime/orchestration/workers/approvals/antigravity-terminal-approval-holds.ts:1`    | Approval  | Screen-based, digit-key answers, state machine                                                                                   |
| 6   | **Unified approval wiring**                | `src/main/runtime/orchestration/workers/approvals/terminal-worker-approvals.ts:1`              | Approval  | `createRuntimeTerminalWorkerApprovals()` wires both providers                                                                    |
| 7   | **Permission catch-up (PTY write guard)**  | `src/main/runtime/terminal/input/permission-catchup-write-guard.test.ts:129`                   | Guard     | Re-checks writability before paste/Enter; blocks on stop-requested or incarnation change                                         |
| 8   | **Agent prompt permission hold**           | `src/main/runtime/terminal/input/agent-prompt-permission-hold.ts:1`                            | Guard     | `AgentPromptPermissionHold` + `waitWhileAgentPromptBlocked()` — predicate-based, 1s recheck                                      |
| 9   | **Claude permission hook channel**         | `src/main/agent-hooks/server/claude-permission-hook-hold.ts:1`                                 | Channel   | `CLAUDE_PERMISSION_HOLD_BUDGET_MS=122000`, `openClaudePermissionHookChannel()`                                                   |

---

## Permission Paths Inventory (Renderer)

| #   | Path                                     | File:Line                                                                                                        | Type        | Grant/Deny Logic                                                                                                                                  |
| --- | ---------------------------------------- | ---------------------------------------------------------------------------------------------------------------- | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| 10  | **macOS TCC permissions** (8 categories) | `src/renderer/src/components/settings/developer-permissions/DeveloperPermissionsPane.tsx:1`                      | System TCC  | Microphone, camera, screen, full-disk-access, automation, local-network, usb, bluetooth — request via `window.api.developerPermissions.request()` |
| 11  | **Onboarding "yolo" defaults**           | `src/renderer/src/components/onboarding/use-onboarding-yolo-permissions.ts:1`                                    | Defaults    | `agentPermissionDefault: 'full-access' \| 'auto' \| 'own' \| 'ask'` — saved per agent                                                             |
| 12  | **Per-agent chat permission overrides**  | `src/renderer/src/components/settings/chat/use-chat-permission-settings.ts:1` + `AgentPermissionMenuOptions.tsx` | Chat launch | Inherited default + per-agent dropdown (`full-access`, `auto`, `own`, `ask`)                                                                      |

---

## Shared Types (Cross-Process)

| Type                                        | File                                                                  |
| ------------------------------------------- | --------------------------------------------------------------------- |
| `AgentPermissionChoice`                     | `src/shared/agent-launch/permissions/tui-agent-permission-choice.ts`  |
| `AgentPermissionMode`                       | `src/shared/agent-launch/permissions/tui-agent-permissions.ts`        |
| `RpcMethodPermission`, `RuntimeDeviceGrant` | `src/main/runtime/rpc/callers/rpc-method-permission.ts`               |
| `WorkerApprovalPayload`                     | `src/main/runtime/orchestration/workers/approvals/worker-approval.ts` |

---

## Key Findings

1. **No implicit blanket trust** — every path has explicit allow/deny
2. **Two approval providers** are independent — Claude (hook) vs Antigravity (screen)
3. **Catch-up guards** prevent writes when PTY state changes mid-operation
4. **Renderer TCC prompts** are threshold-based (notice after N denials)
5. **Onboarding default** + per-agent override = two-layer permission model for chat agents
6. **RPC paired clients** get grants at pair time; `pairing-admin` never granted

---

## Files Not Yet Scanned (out of scope for 10-min box)

- `src/main/runtime/orchestration/db/database-file-permissions.ts` (read, not full)
- `src/main/agent-hooks/server/claude-permission-hook-hold.ts` (read, not full)
- Mobile RPC allowlist (`runtime-rpc-mobile-method-allowlist.ts`)
- All antigravity permission arg inventory tests

---

**Scout complete.** 12 paths documented with file:line sources. Ready for captain review.
