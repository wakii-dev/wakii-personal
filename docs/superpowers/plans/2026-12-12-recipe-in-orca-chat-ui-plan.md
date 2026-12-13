# Recipe trong Chat UI của Orca — Implementation Plan (R2.1a)

> **For agentic workers:** dùng superpowers:executing-plans, task-by-task, TDD mỗi task.

**Goal:** Recipe workflow hiện diện trong **chat UI gốc của Orca** (Home Chat / chat của captain) qua hệ **bot items** sẵn có — không đụng panel team-chat của kit. Owner thấy run đang chạy, từng step, và **duyệt gate ngay trong chat** (pattern `BotNeedsYouCard`).

**Spec:** `docs/superpowers/specs/2026-12-11-recipe-operating-model-spec.md` (Quyết định 3: card run = lớp trình bày subscribe dữ liệu; Quyết định 7: room + DB là hợp đồng dữ liệu).

## Kiến trúc (đã recon)

```
recipe-run CLI (đang chạy thật)
  └─ ghi team-chat.db: recipe_runs / recipe_step_runs / gates / events(recipe.lifecycle)

App main: recipe-chat-bridge (service mới, pattern register-team-chat-builtin)
  └─ poll nhẹ (5s, chỉ khi UI đăng ký) đọc recipe tables
  └─ upsert BotItem cho bot captain: 1 run = 1 item
       status: running→in_progress · done→done · blocked→needs_attention
       worker state = step hiện tại (title "step inspect · dispatch ctx_…")
  └─ gate PENDING → item needs-you (BotNeedsYouCard) + action "Duyệt"
       action = spawn `team-orch gate-resolve --plan --worktree <wt>` qua
       runProcess (KHÔNG copy logic kit), xong refresh item

Renderer: native-chat bot-items rows sẵn có render theo status/worker state —
chỉ thêm variant 'recipe' nếu cần (tuân thủ STYLEGUIDE: tokens, shadcn
primitives, không palette thô, không computed className).
```

**Vì sao bot-items là đúng nền:** WorkerStartParams đã có `origin: "bot-item:<uid>"` (workers gắn item); items có `BotItemWorkerState`, links, và `NativeChatBotNeedsYouCard` — đúng lớp "reader giữ presentation policy" của quy tắc Agent Status.

## Tasks

### Task 1 — Bridge đọc recipe tables (main)

- Create `src/main/recipes-runner/recipe-chat-bridge.ts` + test: đọc DB (chain path đã có `resolveTeamChatDbPath`), trả `RecipeRunView[]` (run + steps + gate pending) — thuần đọc, node:sqlite readonly.
- Test: fixture DB tmpdir (3 bảng + gates), assert view đủ trường.

### Task 2 — Upsert BotItem cho captain

- Đọc `src/main/bots` bot-items host API (bot-items-ops) → tạo/cập nhật item theo runId (origin `recipe-run:<runId>`), idempotent, thuộc bot captain của room.
- Test với bot runtime hiện có (pattern bot-*-host.test.ts).

### Task 3 — Gate approve action

- Item gate pending → handler main spawn `~/.claude/bin/team-orch gate-resolve --plan --worktree <roomWt>` (runProcess, fail-loud) → poll lại bảng gates → cập nhật item.
- Test: fake spawn; DB gates pending→approved.

### Task 4 — Renderer

- Map item 'recipe' vào `NativeChatBotItemNoteRow`/widgets hiện có; chỉ thêm variant tối thiểu. Styleguide bắt buộc; `pnpm lint` + `check:code-quality:changed` phải xanh.
- Verify bằng $electron + Playwright CDP (ORCA_BACKGROUND_LAUNCH=1, screenshot renderer ẩn).

### Task 5 — Battery

- `pnpm tc`, vitest cụm mới + cũ 71/71 giữ xanh, oxlint, design-system changed-lines gate; cập nhật verification status doc.

## Rủi ro

- Bot item ownership: item phải thuộc đúng bot captain — soi kỹ API upsert (Task 2 chặn này trước khi viết renderer).
- Poll phải chỉ chạy khi UI cần (đúng luật lazy/lifecycle service app).
- Không đụng `plugin-service.ts` vùng 303/300 (cấm chạm).
- Design system: mọi màu/size bằng token; gate lint sẽ chặn nếu sai.

## Ngoài scope

- Card trong panel team-chat của kit (Quyết định 3 nói card room — làm sau lớp chat UI này).
- PM matching, project recipes, cron (R2.1 mục khác).
