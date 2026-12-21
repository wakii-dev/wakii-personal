# Bot Group Recipe Integration — Implementation Plan (R2.0)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans để implement plan này task-by-task. Steps dùng checkbox (`- [ ]`) để tracking.

**Goal:** Biến Embedded Recipe System R0 (contract-only) thành engine điều phối bot group: Bot-PM chọn recipe từ catalog, runner deterministic (`step` / `sequence` / `human_gate`) thi công qua worker của group room, checkpoint vào team-chat.db, mọi mutation qua CLI bin hiện có.

**Spec:** `docs/superpowers/specs/2026-12-09-bot-group-recipe-integration-design.md` (approved). `docs/architecture/embedded-recipe-system-r0.md` (R0 contract — frozen, không đổi).

**Architecture:** Runner là thư viện TS seam-driven (mô hình runner cũ P1-3: `runRecipe(graph, ctx, seams)` — việc "đợi settled" thuộc implementation seam, core thuần) chạy trong **CLI `orca`** qua command group mới `orca recipe`. Seams gọi kit bins hiện có (`team-orch worker-start`, `team-orch gate-wait`, `team-chat send`) và đọc/ghi team-chat.db trực tiếp qua `node:sqlite` cho các bảng riêng (`recipe_runs`, `recipe_step_runs`, `recipe_charters`) + event lifecycle idempotent.

**Quy ước chung:**

- Repo: worktree `/Users/hoivu/Desktop/projects/orca`, branch `features/embedded-recipe-r0`
- Test: `pnpm vitest run --config config/vitest.config.ts <paths>` ( KHÔNG bare `pnpm vitest run` — mất alias `@/`)
- Typecheck: `pnpm tc:node` + `pnpm tc:cli`; Lint: `oxlint <changed files>`
- Mỗi task commit riêng, conventional commits tiếng Việt, KHÔNG trailer `Co-Authored-By` AI (ruling 04/10)
- Test consumer của YAML hiện chỉ là `recipe-contract.test.ts` (đọc bằng fs) — các task dưới không đổi cách đó

---

## 0. Ba quyết định wiring (đã điều tra, thay thế phương án `?raw` trong transcript 9/12)

Quyết định `?raw` static imports của session trước **chỉ đúng cho app-main (electron-vite) và vitest**. Nó gãy ở mục tiêu chính của design D4/§9 vì:

1. **`pnpm build:cli` là tsc emit** (`config/scripts/cli-build/build-cli.mjs`: bun check + tsc `--noCheck` → out/cli là JS thuần chạy bằng node). tsc không xử lý `?raw` — import YAML sẽ thành `ERR_MODULE_NOT_FOUND` lúc runtime, fail-loud nhưng gãy.
2. **Kit bins hiện có là bash/python thuần** (`config/team-chat-kit/kit/bin/`) — không import được thư viện TS, không có build step JS.

Vì vậy chốt 3 quyết định:

| #   | Quyết định                                                                                                | Lý do                                                                                                                                                                                                                                                               |
| --- | --------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| W1  | Runner chạy trong **CLI `orca`** (command group `recipe`), KHÔNG phải script riêng trong kit              | CLI đã có build + ship + resolver (kit → `orca` như `team-orch-orca-resolver`); CLI import được `src/main` (precedent: `src/cli/bot-orchestration-eval/*`, `src/cli/profiles/profile-state-location.ts`); tsconfig.cli rootDir `../src` nên emit out/main hoạt động |
| W2  | Bundled YAML nạp qua **codegen module TS** (sinh từ `src/main/recipes/recipes/*.yaml`), KHÔNG phải `?raw` | Một đường nạp duy nhất chạy được ở cả app-main (electron-vite), CLI (tsc), vitest; precedent `config/scripts/generate-skill-bundle-manifest.mjs` + lockstep test `config/scripts/plugin-tree-hash-lockstep.test.mjs`                                                |
| W3  | Kit bin `recipe-run` = **thin shim** resolve orca binary rồi `exec` (giữ PM surface đúng design §9)       | PM brief dùng tên kit ổn định; ORCA_BIN pin (memory dev-app-orca-bin-pin) tự đúng theo resolver; caffeinate đặt trong shim                                                                                                                                          |

Sai lệch so với chữ design §3.2 ("app gọi bootstrap 1 lần"): được giữ nguyên ở Task 6 (đăng ký catalog in-process lúc main start, ~5 dòng, chưa có consumer app-side — `orca recipe list` dùng catalog trong process CLI riêng). Nếu reviewer muốn bỏ, chỉ cần xoá Task 6, không ảnh hưởng task khác.

---

## 1. Sự thật seam đã verify (dùng nguyên, không chế lại)

- **team-chat.db path chain** (mirror `team-orch` dòng 30–46): env override → `~/Library/Application Support/orca/team-chat/team-chat.db` (darwin) / `~/.local/share/orca/team-chat/team-chat.db` (linux). Copy nguyên trạng, kể cả env var name, lúc implement Task 5.
- **Bảng:** `messages(id, room, sender, role, kind, payload, ts)`, `events(kind, room, pane, payload, event_id, ts)` (event_id UNIQUE), `workers(name, room, pane, task, wt, disp, hired_at, ended_at, …)`.
- **Settled detection:** poll events `worker.done`/`worker_done` theo room+name (pattern watcher `auto-close-watch`, vòng 5s); output step = payload tin DONE của worker (`team-chat done --did --test --evidence`) trong `messages`.
- **Seat bận:** `team-orch worker-start` đã từ chối spawn khi name đang có dispatch sống → runner bắt refusal → xếp hàng (poll rồi retry), đúng design "seat bận → xếp hàng".
- **Gate:** marker `$HOME/.claude/chat/.task-gates/<base64url(worktreePath)>.json` `{taskId, planGateOpen:true, worktreePath}`; chờ bằng `team-orch gate-wait --worktree <path>` (poll, timeout mặc định 45'); owner duyệt qua `team-orch gate-resolve` / MCP `resolve_gate` đã có. Worktree của room: tra từ DB (verify cột lúc implement — xem schema rooms bằng `sqlite3 … .schema rooms`).
- **worker-start params** (`src/shared/rpc-contract/orchestration/orchestration-worker-start-params.ts`): `from` bắt buộc, `task` xor `spec`, có `worktree`, `name`, `run`, `timeoutMs`… — kit bin `team-orch worker-start` là surface runner gọi (không gọi RPC trực tiếp).

---

### Task 1: Codegen bundled manifests + lockstep test + bundled catalog

**Files:**

- Create: `config/scripts/generate-bundled-recipe-manifests.mjs`
- Create (generated): `src/main/recipes/bundled-recipe-manifests.generated.ts`
- Create: `src/main/recipes/bundled-recipe-catalog.ts`
- Test: `src/main/recipes/bundled-recipe-manifests.test.ts`
- Edit: `src/main/recipes/index.ts` (export thêm `createBundledRecipeCatalog` + map manifests — additive, không đổi export hiện có)

- [ ] **Step 1: Failing test — drift guard + catalog**

```ts
// src/main/recipes/bundled-recipe-manifests.test.ts
// 1. Đọc mọi src/main/recipes/recipes/*.yaml bằng fs, so với bundledRecipeManifests
//    (map id → yaml string) — thiếu/thừa/khác chuỗi = fail (lockstep, mô hình
//    plugin-tree-hash-lockstep.test.mjs).
// 2. createBundledRecipeCatalog(): parse+validate+register tất cả, không throw,
//    list() trả ≥2 entry, mỗi entry source='bundled', contentHash khớp recipeContentHash.
// 3. Một YAML hỏng_FIXTURE (viết vào tempdir, monkeypatch map) → catalog throw lỗi rõ ràng.
```

- [ ] **Step 2: Generator** — `generate-bundled-recipe-manifests.mjs`: chế độ `--write` sinh file TS (`export const bundledRecipeManifests: Readonly<Record<string, string>> = { … }` với JSON.stringify từng chuỗi, header "GENERATED — chạy lại script, không sửa tay") và chế độ verify mặc định (exit 1 + diff nếu lệch). Thêm script npm `generate:recipes` và gọi verify mode trong pretest CI-battery (ghi vào docs verification).
- [ ] **Step 3: Catalog** — `createBundledRecipeCatalog()`: `createRecipeCatalog()` + register từng entry (parse → validate → issues throw gộp → hash). Fail-loud cả cụm, không register nửa vời.
- [ ] Chạy: generator --write, vitest file mới + `recipe-contract.test.ts` (22/22 giữ xanh), `pnpm tc:node`, oxlint changed. Commit.

### Task 2: Run store — 3 bảng sqlite + checkpoint/resume

**Files:**

- Create: `src/main/recipes-runner/recipe-run-store.ts`
- Test: `src/main/recipes-runner/recipe-run-store.test.ts`

- [ ] **Step 1: Failing test** — mở db ở tmpdir (`node:sqlite`): `ensureSchema` idempotent; `createRun` ghi `{runId, recipeId, contentHash, manifestJson (snapshot nguyên recipe), inputsJson, room, status:'running'}` và từ chối runId trùng; `checkpointStep` upsert `{runId, stepId, iteration, status, dispatchId, output, ts}`; `listDoneSteps(runId)`; `finishRun` set done/blocked/failed + reason; `setCharter/getCharter` (room, role → seats[], updated_at) upsert theo (room, role); charter thiếu → get trả undefined.
- [ ] **Step 2: Implement** — `node:sqlite` (`DatabaseSync`), WAL như kit, mọi statement prepare một lần. KHÔNG đụng bảng của kit (chỉ CREATE 3 bảng mới `IF NOT EXISTS`). DB path resolver: tham số hoá (mặc định nhận path từ caller) — resolver thật nằm Task 5.
- [ ] Vitest + tc:node + oxlint. Commit.

### Task 3: Runtime inputs validation + value resolution `$input`/`$node`

**Files:**

- Create: `src/main/recipes-runner/recipe-run-inputs.ts`
- Create: `src/main/recipes-runner/recipe-run-value-resolution.ts`
- Test: `src/main/recipes-runner/recipe-run-inputs.test.ts`, `recipe-run-value-resolution.test.ts`

- [ ] **Step 1: Failing test — inputs**: thiếu required / key lạ / sai type (`string|number|boolean|json|artifact_ref` — artifact_ref nhận string) → lỗi có tên field; đủ + đúng → pass. `json` port chấp nhận object/array/scalar.
- [ ] **Step 2: Failing test — resolution**: `$input.x` tra giá trị inputs; `$node.id.out` tra output đã settled của node trước (ValueStore keyed `node:<id>:<out>`); literal giữ nguyên; ref tới node chưa có output → lỗi "chưa settled, không forward"; khai báo `inputTypes` mà type lệch → lỗi; giá trị render thành chuỗi prompt bằng stable stringify (scalar → as-is, object → JSON sort key). Chỉ nhận ref dạng chuỗi nguyên vẹn `$input.…`/`$node.…` (match prefix + slug, không interpolation tự do — khác P1-3).
- [ ] **Step 3: Implement** — thuần, không IO. Xuất `validateRunInputs(recipe, inputs)` và `resolveStepInputs(node, store)`.
- [ ] Vitest + tc:node + oxlint. Commit.

### Task 4: Engine — state machine seam-driven + pre-flight

**Files:**

- Create: `src/main/recipes-runner/recipe-run-engine.ts`
- Test: `src/main/recipes-runner/recipe-run-engine.test.ts`

Seams (đối chiếu design §5, mở rộng từ runner cũ P1-3):

```ts
export type RecipeRunSeams = {
  dispatchStep(args: {
    node: StepNode
    renderedPrompt: string
  }): Promise<{ dispatchId: string; output: string }>
  humanGate(args: { node: HumanGateNode; runId: string }): Promise<'approved'> // reject = dừng
  roomLine(args: { id: string; text: string; room: string }): void // id `recipe:<runId>:<stepId>:<iter>:<stage>` — idempotent
  escalateBlocked(args: { runId: string; stepId: string; reason: string }): void
  saveStepRun(record: StepRunRecord): void
}
```

- [ ] **Step 1: Failing test — pre-flight**: cây có `parallel`/`repeat`/`watch` → `UNSUPPORTED_AT_RUNTIME` TRƯỚC step đầu (không roomLine, không dispatch); recipe cần vai không có trong charter map → fail-loud trước run; seat không tồn tại trong danh sách sống (seams.listLiveSeats()) → fail-loud.
- [ ] **Step 2: Failing test — engine**: sequence đúng thứ tự (dispatchStep gọi theo thứ tự steps); output node trước feed `$node` node sau; human_gate pause (gate promise chưa resolve → dispatch sau đó chưa gọi) rồi resume; checkpoint sau mỗi step settled; resume bỏ qua step done (feed store có sẵn done steps); escalate khi gate reject/dispatch throw; re-run cùng runId bị seams từ chối qua store (engine nhận run đã tồn tại → lỗi); status cuối done/blocked/failed đúng; roomLine id đúng format.
- [ ] **Step 3: Implement** — chạy đệ quy theo `steps` (chỉ sequence/step/human_gate — flatten sequence lồng); fail-fast mọi lỗi; không timeout/cancel (ngoài scope design §11).
- [ ] Vitest + tc:node + oxlint. Commit.

### Task 5: Bin adapter (seam thật) + CLI `orca recipe`

**Files:**

- Create: `src/main/recipes-runner/recipe-run-db-path.ts` (mirror chain team-orch 30–46, test riêng bằng env override)
- Create: `src/main/recipes-runner/recipe-run-bin-seams.ts`
- Create: `src/cli/recipes/recipe-command.ts` (+ đăng ký spec/dispatch theo pattern `src/cli/specs` + `src/cli/dispatch/dispatch.ts` — đọc 2 file đó trước khi viết)
- Test: `src/main/recipes-runner/recipe-run-bin-seams.test.ts` (inject spawn/poll fake), `src/cli/recipes/recipe-command.test.ts`

- [ ] **Step 1: dispatchStep thật** — resolve role→seat qua charter (store) → seat bận (worker-start exit refuse) → poll 5s rồi retry (xếp hàng, cap vô hạn — R2.0 không timeout) → spawn `team-orch worker-start --from <pm> --name <seat> --room <room> --task <renderedPrompt>` (bindir `$HOME/.claude/bin`, fallback trong repo như team-orch) → poll events `worker.done` đúng room+name → đọc tin DONE mới nhất của sender trong messages → trả output. Spawn qua `runProcess`/`spawnProcess` từ `@orca/process-host` (quy tắc Windows), KHÔNG `child_process` trần.
- [ ] **Step 2: humanGate thật** — tra worktree room từ DB → viết marker (taskId `recipe:<runId>:<nodeId>`) → `team-chat send --channel <room>` prompt node → `team-orch gate-wait --worktree <wt>` (truyền --timeout lớn; gate-wait exit ≠ 0 → escalate). Room không có worktree → escalateBlocked, không crash.
- [ ] **Step 3: roomLine thật** — insert thẳng `events` (kind `recipe.lifecycle`, event_id = lifecycle id, `ON CONFLICT(event_id) DO NOTHING` — idempotent, pattern unique index events) + bản hiển thị qua `team-chat send --channel <room>` (fence: luôn có channel).
- [ ] **Step 4: CLI** — `orca recipe list [--json]` (catalog từ Task 1); `orca recipe run --recipe <id> --inputs '<json>' --channel <room> [--run-id <id>]` (flow: validate inputs → pre-flight → createRun → engine → post output tổng); `orca recipe charter set --channel <room> --role <role> --seats a,b` + `charter show`; `orca recipe status --run-id <id>`; `orca recipe resume --run-id <id>` (snapshot manifestJson propios — recipe hiện hành đổi hash → từ chối trừ khi `--force-hash`). Local-only handler (không cần RuntimeClient).
- [ ] **Step 5: Smoke test** (design §10.4): fake spawn toàn bộ (script echo kiểm soát events/messages trong tmpdir db) → chạy end-to-end 1 recipe 2 step + 1 human_gate, assert lifecycle events + checkpoints + output.
- [ ] Vitest + `pnpm tc:cli` + `pnpm tc:node` + oxlint. Commit.

### Task 6: App bootstrap đăng ký catalog (D2)

**Files:**

- Edit: main startup (tìm site đăng ký 1 lần theo pattern bootstrap hiện có — `src/main/index.ts` hoặc app-init tương đương)
- Test: nơi phù hợp theo pattern bootstrap test hiện có

- [ ] Gọi `createBundledRecipeCatalog()` một lần lúc main start, giữ instance lazy (chưa có consumer — chuẩn bị cho renderer/RPC sau). Fail-loud theo kit (log + continue, không chặn khởi động app vì recipe hỏng). Vitest + tc:node. Commit.

### Task 7: Kit bin `recipe-run` + manifest + rehash

**Files:**

- Create: `config/team-chat-kit/kit/bin/recipe-run` (bash: resolve orca theo pattern `team-orch-orca-resolver` — tôn trọng ORCA_BIN; darwin: `exec caffeinate -i "$ORCA_BIN" recipe run "$@"`, non-darwin bỏ caffeinate; `--list`/`charter`… forward nguyên argv sau `recipe`)
- Edit: `config/team-chat-kit/kit/kit.json` (provides entry mới)
- Test: `config/team-chat-kit/kit/tests/recipe-run-shim.test.mjs`

- [ ] Failing test shim (forward argv đúng, resolve ORCA_BIN, không gọi orca thật — fake binary in PATH).
- [ ] **BẮT BUỘC**: rehash kit (`kitHash` + fingerprint CÙNG commit với content — quy tắc kit-verification-layers; chạy `node config/team-chat-kit/kit/tests/kit-verify-manifest.mjs` 31 asserts + verify e2e kit tests).
- [ ] Deploy đường dẫn thử: `kit-drift-deploy` (không bắt buộc commit production deploy). Commit.

### Task 8: Verification battery + PR

- [ ] `pnpm vitest run --config config/vitest.config.ts src/main/recipes src/main/recipes-runner src/cli/recipes` — tất cả xanh, suite recipe cũ 22/22 giữ nguyên.
- [ ] `pnpm tc` (node + cli + web) exit 0; `oxlint` changed-files sạch; `pnpm run check:code-quality:changed` pass.
- [ ] Generator verify mode: `node config/scripts/generate-bundled-recipe-manifests.mjs` (no flag) exit 0.
- [ ] Ghi verification status vào `docs/architecture/embedded-recipe-system-r0.md` §12.2 (append dòng R2.0) + cập nhật `src/main/recipes/README.md`.
- [ ] PR theo `.github/pull_request_template.md`, base `wakii-dev`, mô tả trước/sau + cơ chế + vì sao codegen thay `?raw` (mục 0 plan này).
- [ ] Pilot thật với room + bot thật: chỉ chạy khi owner yêu cầu (design §10.4).

---

## Rủi ro & hàng rào (thêm vào bảng design §12)

| Rủi ro                                                  | Hàng rào                                                                                                 |
| ------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| tsc CLI emit kéo src/main vào out/ làm phình bundle CLI | Task 5 kiểm out/cli sau build; recipes-runner chỉ dependency thuần (node:sqlite, yaml qua public API R0) |
| Runner node:sqlite lock đụng kit python sqlite          | WAL + timeout 5s như kit; bảng riêng, không đụng schema bảng kit                                         |
| Gate marker mồ côi khi run chết giữa human_gate         | resume hiển thị gate đang mở trong `status`; đóng bằng gate-resolve sẵn có                               |
| `events.event_id` đụng độ format khác của kit           | prefix `recipe:` namespace riêng — trùng pattern P1-3 đã chạy thật                                       |
| Kit rehash quên / provides thiếu                        | Task 7 có verify bắt buộc 31 asserts; CẤM commit kit file chưa rehash                                    |

## Ngoài scope (giữ nguyên design §11)

`parallel`/`repeat`/`watch` runtime, project/user recipe sources, cancel/timeout/retry, Policy Engine, UI panel, thay đổi bất kỳ thứ gì trong R0 contract/schema/catalog hiện có.
