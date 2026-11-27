# org-chat-kit — agents + skills cho Org Chat (wakii-organization)

**Ship cùng app — cài là có đủ.** Kiến trúc 2 kênh:

| Kênh                                                                                                                                                                 | Gì                                     | Cơ chế                                                                                                                                               |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Skills đơn file** (39: workflow, kỷ luật, process, orca-\*)                                                                                                        | `skills/<name>/SKILL.md` ở repo root   | Kênh chính thức: `pnpm generate:skill-bundle-manifest` → `resources/skills/current-manifest.json` → app **tự cài** cho mọi install (pin theo commit) |
| **Agents** (16 SOUL: captain, warden, scout…)                                                                                                                        | `.claude/agents/<name>.md` ở repo root | Claude Code session trong repo dùng trực tiếp; đóng gói vào kit lúc build (không bản copy tĩnh trong kit)                                            |
| **Kit nguyên thư** (bots.yaml + 4 skill đa file: huashu-design, ui-ux-pro-max, mobile-design, frontend-design + vendor bughunter 85 + ROUTING + validator + scripts) | `config/org-chat-kit/`                 | `extraResources` trong `config/electron-builder.config.cjs` → app có tại `process.resourcesPath/org-chat-kit`                                        |

`config/org-chat-kit` **không giữ bản copy** agents/skills đơn-file — lúc build,
`extraResources` gộp `.claude/agents` → `org-chat-kit/agents` cùng lúc copy kit
nguyên thư. Skills đơn-file **không** nằm trong kit đóng gói — app phân phối qua
kênh manifest (`process.resourcesPath` chỉ cần 4 skill đa file + vendor).

## Mô hình quản lý — mỗi loại dữ liệu đúng 1 nơi

| Dữ liệu                           | Nguồn khai báo duy nhất                           | Generated (cấm sửa tay)                  |
| --------------------------------- | ------------------------------------------------- | ---------------------------------------- |
| Routing agent↔skill               | frontmatter `skills:` (agent) + `agents:` (skill) | `ROUTING.md` (block GENERATED)           |
| Roster · providers · environments | `bots.yaml`                                       | —                                        |
| Agent SOUL                        | `.claude/agents/<name>.md`                        | SOUL.md bot (infuse-souls stamp version) |
| Skill đơn-file                    | `skills/<name>/SKILL.md`                          | manifest (`resources/skills/`)           |
| Skill đa file + vendor            | `config/org-chat-kit/skills/` · `vendor/`         | —                                        |

Mọi script đọc `bots.yaml`/agents **chỉ qua `lib/orgkit.py`** (CLI cho bash:
`providers` · `bots --machine` · `env` · `agents-dir` · `kit-version` ·
`routing`; import cho python). Không script nào tự regex bots.yaml.
Gate nhất quán: `python3 config/org-chat-kit/validate-routing.py` — check 8
luật (routing hai chiều · reference treo · bots.yaml hợp lệ · ROUTING.md =
generated · SOUL không drift); `--fix` regen ROUTING.md.

Lần chạy đầu (Phase 1 wiring): OrgChatStore đọc `resources/org-chat-kit/bots.yaml`
seed roster + infuse SOULs cho bot → **mở app là tổ chức sẵn sàng** — captain,
warden, scout... tồn tại, skills đã cài, không bước setup tay nào cho owner.

Port từ `wakii-personal/config/team-chat-kit/kit/` (32 agents) về roster tối giản của
Org Chat, thích ứng **đa máy**: room thay grid-pane, federation dispatch thay
team-orch local, roster sống trong `org-chat.db` thay `roster.json`.

Nguồn thiết kế: `docs/superpowers/specs/2026-11-26-org-chat-design.md`.
Rule vận hành gốc: `wakii-personal/rules/team-ops/` (dispatch 5 điều, autonomy 12 điều,
gitflow 2 kiểu, worktree discipline).

**Liên kết agent ↔ skill**: [`ROUTING.md`](./ROUTING.md) là bản đồ chuẩn — mỗi
agent khai báo `skills:` trong frontmatter SOUL (`!` = luôn nạp, chú thích =
theo trigger), mỗi skill khai báo ngược `agents:`. Hai nơi phải khớp ROUTING.md.

## Roster

| Agent                   | File                       | Sống ở            | Gốc personal                                        |
| ----------------------- | -------------------------- | ----------------- | --------------------------------------------------- |
| Captain                 | `agents/captain.md`        | hub               | `captain.md`                                        |
| Warden                  | `agents/warden.md`         | hub               | `gate-keeper.md` + `code-reviewer.md`               |
| Scout                   | `agents/scout.md`          | hub + mọi máy con | mới (captain.md nhắc "Scout")                       |
| Impact Analyst          | `agents/impact-analyst.md` | hub hoặc máy con  | `phase0-impact-analyst.md`                          |
| Spec Critic             | `agents/spec-critic.md`    | hub hoặc máy con  | `spec-critic.md`                                    |
| Plan Critic             | `agents/plan-critic.md`    | hub hoặc máy con  | `plan-critic.md`                                    |
| Mason                   | `agents/mason.md`          | máy con           | `mason.md`                                          |
| Dev                     | `agents/dev.md`            | máy con           | `be-dev`/`fe-dev`/`ui-dev`/`mobile-dev` gộp generic |
| Task Executor           | `agents/task-executor.md`  | máy con           | `task-executor.md`                                  |
| Reviewer                | `agents/reviewer.md`       | máy con           | `code-reviewer.md`                                  |
| E2E                     | `agents/e2e.md`            | máy con           | `e2e-runner.md`                                     |
| Forge                   | `agents/forge.md`          | máy con           | `forge.md`                                          |
| Designer                | `agents/designer.md`       | hub hoặc máy con  | `designer.md`                                       |
| Design-system (Artisan) | `agents/design-system.md`  | hub (repo Wakii)  | `design-system.md`                                  |
| A11y Architect          | `agents/a11y-architect.md` | theo nhu cầu      | vendor nguyên bản                                   |
| Bug Hunter              | `agents/bug-hunter.md`     | hub hoặc máy con  | mới — dùng vendor `claude-bughunter`                |

## Bots (`bots.yaml` + `setup-bots.sh`)

Bot runtime ứng với agent: **hub 9 bot thường trực/tr theo nhu cầu** (captain ·
warden · scout · impact-analyst · spec-critic · plan-critic · designer ·
design-system · bug-hunter) + **mỗi máy con 6 bot** (mason · dev×2 · reviewer ·
e2e · forge · scout) → 21 instance trên 2 máy docker.

## Upgrade theo version app

Kit gắn version với app: **`<package.json version>+<git short sha>`** (vd
`1.4.214+22068582af`). Mỗi kênh upgrade theo cách riêng:

| Kênh                                                 | Cơ chế upgrade khi app lên version mới                                                                                                                                                                                                                                                                                 |
| ---------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Skills đơn file (kênh chính thức)                    | **Tự động** — manifest pin theo bundled commit; app install/pin đúng version khi chạy (đã có sẵn trong upstream)                                                                                                                                                                                                       |
| Kit resources (`process.resourcesPath/org-chat-kit`) | **Tự động** — extraResources đóng gói theo build, app mới = kit mới trên đĩa                                                                                                                                                                                                                                           |
| SOUL bot đã nạp trên máy                             | `infuse-souls.sh` — version-aware: stamp `kit-version` trong header SOUL; **cùng version → no-op (CURRENT)** · khác version → backup `.kit-bak.<cũ>` rồi ghi mới (UPGRADED) · `--check` báo cáo MISSING/CURRENT/STALE, **exit 1 khi có stale** (chạy trong CI kit / trước dispatch) · `--force` đè cả khi cùng version |
| MEMORY.md bot                                        | **Không bao giờ đè** qua mọi upgrade — memory là của bot                                                                                                                                                                                                                                                               |

Vòng đời đã verify: INFUSED → CURRENT (no-op) → STALE (exit 1) → UPGRADED
(backup giữ bản cũ) → CURRENT.

Phase 1 wiring: app start so stamp SOUL với version build → tự infuse upgrade
(entropy tương tự infuse-souls.sh, chạy trong org-chat-worker).

## Tools cho bots

Đề xuất tool per-bot (MCP + CLI) — xem [TOOLS.md](./TOOLS.md): khung 5 lớp,
bảng tool theo vai, 4 quyết định chờ owner duyệt (manifest / chỗ chạy MCP /
ranh giới bug-hunter / secrets). Trạng thái PROPOSAL — chưa triển khai.

## Multi provider

SOUL + skills dùng **Agent Skills format chuẩn** (SKILL.md thuần text) — Claude
Code, Codex CLI, OpenCode, Goose, Hermes, AntiGravity... đều nạp được (`tools:`
frontmatter là dialect Claude, harness khác bỏ qua). Kit không khóa provider:

- `bots.yaml` → `providers:` registry (probe command mỗi cái — thêm provider =
  1 dòng) + `agent:` per-bot dạng **danh sách fallback** `[claude, codex]` —
  provider đầu CÀI trên máy thắng
- Ưu tiên theo vai: judgment (captain/warden/reviewer) → claude · code
  (dev/mason/task-executor) → codex · rẻ (scout) → pi/claude
- `check-providers.sh` — **check thật trên MỌI máy** (hub + từng container qua
  docker exec) + resolve fallback list per-bot → READY / DEGRADED→fallback /
  ⚠ BLOCKED; exit 1 khi có bot BLOCKED (chạy trước dispatch, trong CI kit).
  `--hub` để chỉ check hub.
- Máy con ĐÃ cài claude 2.1.332: native install vào `~/.local/bin` (trong
  volume `wakii-home` — sống qua recreate) + `PATH` thêm qua compose
  `environment` + Dockerfile `RUN curl … install.sh` cho image mới. Pairing
  đã verify sống sót qua recreate (device reconnect tự động).
- Thêm provider mới trên máy con: 1 dòng install (curl native / npm khi có)
  → `check-providers.sh` tự nhận qua registry `providers:` trong bots.yaml
- Frontmatter `tools:` chỉ ràng buộc Claude Code agent files (`.claude/agents/`);
  bot runtime không đọc dòng này

## Bots (`bots.yaml` + `setup-bots.sh` + `infuse-souls.sh`)

- `seed-bots.sh` — **một lệnh dựng default**: drive UI thật qua CDP theo
  bots.yaml (popover → New bot → Create), idempotent (SKIP cái có sẵn), chạy
  infuse sau. CLI không tạo bot trực tiếp (thiết kế owner-consent — chỉ offer).
- `infuse-souls.sh` — **nạp SOUL chi tiết** sau khi bot được accept: transform
  `agents/<name>.md` (strip frontmatter → purpose 1 dòng → `## How I work` →
  `## Skills`) ghi vào SOUL.md của bot (hub: `~/.orca/bots/<slug>/`; máy con:
  `/home/orca/.orca/bots/<slug>/` qua docker exec). MEMORY.md chỉ seed khi thiếu;
  SOUL cũ backup `.kit-bak` khi `--force`. Bot chưa accept → PENDING.
  Luồng: `setup-bots.sh` → owner accept → `infuse-souls.sh` → bot chạy với
  soul đầy đủ (không chỉ 1 dòng purpose).
- `a11y-architect` + `task-executor` ad-hoc (không thường trực — ghi cuối yaml).

## Vendored (`vendor/claude-bughunter/`)

Bộ 85 skills bug-hunting/red-team external từ
[elementalsouls/Claude-BugHunter](https://github.com/elementalsouls/Claude-BugHunter)
(commit `c5ff117`, 2026-11-26) — hunt-\* per vuln class từ 681 disclosed H1
reports, enterprise platform chains (M365/Entra, Okta, vCenter, SSL-VPN),
recon/OSINT, triage-validation (7-Question Gate), evidence-hygiene.

- License: code MIT · content CC BY 4.0 — credit **Sachin Sharma / Claude-BugHunter**
  (xem `vendor/claude-bughunter/LICENSE`, `NOTICE`, `LICENSE-CONTENT`)
- Update: `git clone --depth 1` lại upstream → copy đè `skills/` + ghi lại commit
- **Chỉ dùng qua `@bug-hunter` trên target có ủy quyền rõ ràng** (bug bounty
  in-scope, engagement letter, tài sản riêng) — engagement frame trong thread
  trước turn đầu, scope fail-closed, KHÔNG submit report ra ngoài khi owner
  chưa duyệt

Namespace: `bot:<name>` (hub) · `bot:<name>@<environment>` (máy con). Dev tách
thành be/fe/ui/mobile bằng per-room template khi project cần.

## Skills (`skills/`)

**Workflow superpowers (xương sống):**

| Skill                      | Cho        | Việc                                                              |
| -------------------------- | ---------- | ----------------------------------------------------------------- |
| `org-superpowers-workflow` | captain    | P0→P5 có gates + mindset browser-là-nơi-làm-việc                  |
| `brainstorming`            | captain    | P1 — một câu hỏi/lượt, spec có success criteria đo được           |
| `writing-plans`            | captain    | P3 — ticket DAG `blocked_by` + exit criteria, granularity 30/240' |
| `executing-plans`          | captain    | P4 — theo DAG, [PLAN] gate, verify-first, cleanup-on-done         |
| `story-workflow`           | captain    | Feature lớn: project room + SF + bracket + watchdog               |
| `test-driven-development`  | dev, mason | RED→GREEN→REFACTOR, test mason là hợp đồng                        |
| `test-authoring`           | mason      | Acceptance test từ DoD, RED đúng nghĩa, bám infra repo            |

**Kỷ luật process:**

| Skill                | Cho                   | Việc                                                                                     |
| -------------------- | --------------------- | ---------------------------------------------------------------------------------------- |
| `security-review`    | dev, reviewer, warden | Checklist phòng thủ 10 mục + pre-deploy gate (nguồn: WorldFlowAI/everything-claude-code) |
| `dispatch-brief`     | captain               | 3 bằng chứng + brief dòng 1 worktree tuyệt đối                                           |
| `hand-back-6`        | mọi worker            | Khuôn DONE 6 mục                                                                         |
| `wait-what`          | captain               | Protocol tin owner mơ hồ                                                                 |
| `verify-first`       | captain               | Không mở pipeline khi DONE cũ chưa verify                                                |
| `crew-recovery`      | captain               | Máy con chết → thu việc về                                                               |
| `constitution-check` | mọi bot               | Đúng đắn trên hết · KHÔNG BỊA · DONE 3 phần                                              |
| `investigate-first`  | mọi worker            | Evidence trước khi sửa code                                                              |
| `verify-and-stop`    | mọi worker            | Proof đủ là dừng, không mở rộng scope                                                    |
| `surgical-patch`     | dev                   | Fix ở lớp hẹp nhất có trách nhiệm                                                        |
| `lean-build`         | dev                   | Reuse trước, non-goals tường minh, điều kiện dừng rõ                                     |
| `token-review`       | captain               | Chi tiêu đắt → sửa brief (không phê worker)                                              |
| `session-handoff`    | mọi bot               | Handoff doc 4 mục khi đổi turn/bot                                                       |
| `post-task-ritual`   | captain               | 7 bước tự-cải thiện sau task lớn                                                         |
| `caveman`            | worker output         | Giọng ngắn: answer-first, payload nguyên văn                                             |

**Design layer (P2):**

| Skill                    | Cho                | Việc                                                         |
| ------------------------ | ------------------ | ------------------------------------------------------------ |
| `mock-prototype`         | designer, captain  | 3 hướng HTML → link vào room → owner click chọn → hand-off   |
| `huashu-design`          | designer           | Methodology 花叔Design — vendored nguyên bản từ personal kit |
| `frontend-design`        | designer, dev      | Hướng visual có chủ đích — vendored nguyên bản               |
| `figma-implement-design` | designer, dev      | Design-to-code từ Figma — vendored nguyên bản                |
| `mobile-design`          | designer, dev      | Design mobile — vendored nguyên bản                          |
| `ui-ux-pro-max`          | designer           | Chuẩn UI/UX tổng hợp — vendored nguyên bản                   |
| `wakii-tokens-workflow`  | design-system, dev | Bản đồ token ↔ tình huống repo Wakii — vendored nguyên bản   |

## Cố ý KHÔNG port (ở tầng khác)

- **Runtime cung cấp** (orca-ide/orcad ship sẵn): `orca-cli`, `orchestration`,
  `orca-computer-use`, `orca-linear` — worker load qua `skills get` của runtime.
- **Repo AGENTS.md đã cover**: electron-renderer / UI validation rules
  (`ORCA_BACKGROUND_LAUNCH`, CDP screenshot).
- **Per-room khi cần**: `ba-*` (business analyst), `seo-optimizer`, `senior-*`,
  `writing-for-agents`, `fe-self-verify`, `issue-fix-loop`,
  `researching-github-landscape`, `wakii-mindmap` (đủ nhỏ để captain tự làm),
  `ponytail`/`ponytail-audit`, `rule-authoring` — room template khai báo thêm khi
  project cần, không mặc định.

## Nguyên tắc thích ứng đa máy (áp mọi agent)

1. Giao tiếp = **message vào room** (kind theo spec: text/event/dispatch/result/gate/digest) — không còn pane grid.
2. Dispatch = `worker-start --on <environment>` qua FederationBridge; 3 bằng chứng trước khi ticket thành `dispatched`.
3. Worktree theo ticket: `org-<ticket>-<slug>` **trên máy con** — 1 worktree · 1 ticket · 1 worker.
4. Budget ticket là giới hạn cứng: time worker tự dừng, token là ước tính mềm (ghi rõ "ước tính").
5. Mọi output kèm nguồn máy: chip `@env` (presence derive từ run links).
6. **PR merge là quyền riêng của owner** — không bot nào auto-merge, kể cả khi CI xanh.
7. Commit regime thống nhất: worker commit **atomically trong worktree ticket**
   (chỉ file scope, không `git add -A`/`--no-verify`) — KHÔNG push/PR/merge;
   captain verify diff qua commits → mở PR → owner merge → cleanup worktree.

## Luật enforce ở đâu

- **Code-enforced** (OrgChatService): dispatch 3 bằng chứng, budget time, ticket
  status machine, DAG cycle, gate `merge` luôn manual, maxConcurrent/room.
- **SOUL-enforced** (agent file này): verify-first, wait-what, chat style, hand-back 6,
  scope fence, read-only fences của warden/scout/critic.
