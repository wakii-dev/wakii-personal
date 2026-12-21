# Bot Group Recipe Integration — Design (R2.0)

- **Date:** 2026-12-09
- **Branch base:** `features/embedded-recipe-r0`
- **Status:** Approved design, pre-plan
- **Predecessor:** `docs/architecture/embedded-recipe-system-r0.md` (R0 contract, frozen)

## 1. Mục đích

Biến Embedded Recipe System từ contract-only thành engine điều phối cho bot group:
Bot-PM chọn recipe, runner deterministic thi công qua worker của group. Đây là pha
execution đầu tiên — tương đương "R2 — Controlled execution" trong roadmap R0, được
owner approval riêng qua brainstorming này. **R0 contract không đổi** (validate,
catalog, hash, schema giữ nguyên freeze).

## 2. Quyết định đã chốt (brainstorming 2026-12-09)

| #   | Câu hỏi                | Quyết định                                                                                                           |
| --- | ---------------------- | -------------------------------------------------------------------------------------------------------------------- |
| D1  | Trigger model          | Bot-PM chọn recipe từ catalog; runner dispatch worker (2-lớp: PM quyết, engine chạy)                                 |
| D2  | Catalog scope          | **Global catalog** — register 1 lần ở bootstrap, mọi group dùng chung                                                |
| D3  | `agentRef` nghĩa là gì | **Tên vai** (role name), PM/runner map vai → worker thật qua group charter lúc dispatch                              |
| D4  | Approach               | **A — Runner library, PM gọi**: runner chạy trong bin process, PM chỉ chọn recipe + inputs + qua [PLAN] gate         |
| D5  | Node scope R2.0        | `step` / `sequence` / `human_gate` chạy thật; `parallel` / `repeat` / `watch` **fail-loud** "unsupported-at-runtime" |
| D6  | Role mapping           | 3 lớp: recipe khai vai → charter gán seat → runner chọn seat rảnh                                                    |

## 3. Kiến trúc

```
Owner → task vào room
Bot-PM (pane, role PM trong group room):
  1. catalog.list() → match intent theo name/description/input schema
  2. Chuẩn bị inputs theo schema recipe (type-safe, required ports đủ)
  3. [PLAN] gate: "chạy recipe <id> inputs <json>" — ĐỢI owner duyệt
     (memory rule: plan-gate-wait-for-approval)
  4. Duyệt xong → CLI: recipe-run --recipe <id> --inputs '<json>' --channel <room>
Runner (thư viện mới, chạy trong bin process, caffeinate khi nền):
  5. runRecipe(recipe, ctx, seams) — deterministic state machine
  6. Mỗi step: roomLine started → dispatch seat worker → đợi settled → roomLine settled
  7. human_gate: pause + gate CLI → owner duyệt → tiếp tục
  8. Xong: post output tổng vào room
```

### 3.1 Runner R0 mới, tách khỏi hệ cũ

Hai hệ recipe tồn tại song song, **không adapter**:

- Hệ cũ P1-3: `src/main/runtime/orchestration/recipes/recipe-parser.ts` + `recipe-runner.ts`
  — `RecipeGraph`, agent whitelist, string interpolation `{{x.output}}`, step + repeat only.
  Giữ nguyên cho team-ops hiện có.
- R0: `src/main/recipes/` — `RecipeDefinition`, 6 node types, typed ports, `$input`/`$node` refs.
  Runner mới (tên làm việc `r0-runner`) chạy trên `RecipeDefinition`.

Lý do không adapter: RecipeGraph string-only mất typed ports + human_gate + parallel;
ép R0 vào mô hình cũ = mất contract.

### 3.2 Catalog global

Bootstrap đăng ký bundled YAML (`src/main/recipes/recipes/*.yaml`) 1 lần. Catalog
ephemeral in-process như R0. Biểu hiện cụ thể: một hàm bootstrap dùng chung — app
gọi 1 lần lúc khởi động; CLI bin gọi đầu mỗi lần chạy (catalog sống trong process
bin). Project/user recipes thêm sau (ngoài scope R2.0).

## 4. Role mapping 3 lớp

| Lớp           | Nội dung                                                                                      | Ổn định                              |
| ------------- | --------------------------------------------------------------------------------------------- | ------------------------------------ |
| Recipe YAML   | `agentRef: engineering.implementer` — TÊN VAI                                                 | Cố định, không đổi theo group        |
| Group charter | `roles:` map vai → seat (bot member): `engineering.implementer: [dev]`                        | Config từng group, owner duyệt 1 lần |
| Dispatch      | runner tra charter → seat → `worker-start`; seat bận → xếp hàng; seat rỗng → escalate `[HỎI]` | Runtime                              |

Vai đề xuất khớp bot hiện có:

| Vai                       | Seat ví dụ |
| ------------------------- | ---------- |
| `engineering.implementer` | dev        |
| `engineering.reviewer`    | reviewer   |
| `verify.gate`             | warden     |
| `research.scout`          | scout      |
| `ops.infra`               | forge      |

Quy tắc:

1. Charter thiếu vai mà recipe cần → fail-loud lúc validate trước run (không giữa chừng).
2. PM không tự chế mapping — chỉ tra charter.
3. `human_gate.authorityRef: owner` luôn map owner (human), không map bot.
4. R2.0 tuần tự: mỗi vai cần ≥1 seat. Khi mở `parallel` sau, vai nhiều seat chạy song song tự nhiên.

## 5. Seams (4)

| Seam              | Nối vào                            | Hành vi                                                                                       |
| ----------------- | ---------------------------------- | --------------------------------------------------------------------------------------------- |
| `dispatchStep`    | team-orch worker-start hiện có     | role → charter seat → dispatch → đợi settled → output từ tin DONE                             |
| `humanGate`       | plan-gate CLI hiện có (bảng gates) | đăng ký gate với prompt của node → pause chờ approve → tiếp tục                               |
| `roomLine`        | team-chat send CLI                 | lifecycle tin idempotent id `recipe:<runId>:<stepId>:<iter>:<stage>` (pattern runner cũ P1-3) |
| `escalateBlocked` | team-chat send `[HỎI]`             | runner dừng, báo owner: runId, stepId, lý do, state đã checkpoint                             |

Fence bắt buộc: mọi mutation qua CLI bin giữ fail-loud; `chat_send` luôn
`--channel <room>` đúng room (memory: team-chat-send-default-room-fence-mismatch).

## 6. Node support R2.0

| Node         | Runtime                              |
| ------------ | ------------------------------------ |
| `step`       | dispatch seat worker, capture output |
| `sequence`   | tuần tự                              |
| `human_gate` | gate CLI + pause                     |
| `parallel`   | fail-loud `UNSUPPORTED_AT_RUNTIME`   |
| `repeat`     | fail-loud `UNSUPPORTED_AT_RUNTIME`   |
| `watch`      | fail-loud `UNSUPPORTED_AT_RUNTIME`   |

Fail-loud = recipe hợp lệ về contract nhưng runner từ chối rõ ràng, post tin room
giải thích, không dispatch nửa chừng. Pre-flight validate: runner quét cây node
trước khi chạy step đầu; gặp node chưa hỗ trợ → dừng ngay, không thi công một phần.

## 7. State + persistence

- 2 bảng mới trong team-chat DB: `recipe_runs` (runId, recipeId, contentHash, inputs
  json, status: running/done/blocked/failed, room) và `recipe_step_runs` (runId,
  stepId, iteration, status, dispatchId, output, timestamps).
- Checkpoint sau mỗi step settled — crash resume: bước done bỏ qua, chạy tiếp từ bước
  kế. contentHash chốt recipe lúc start; recipe đổi giữa chừng run đang sống → run
  giữ hash cũ (manifest snapshot ở catalog entry).
- Recipe idempotency: `roomLine` id idempotent như P1-3; re-run cùng runId bị từ chối.

## 8. Security / authority (trả lời 8 câu R0 §11, mức R2.0)

1. **Ai được submit/chọn recipe:** Bot-PM qua charter; mọi run phải qua [PLAN] gate owner duyệt.
2. **agentRef nào được resolve:** chỉ vai có seat trong charter của group run.
3. **Step được access gì:** quyền của worker được dispatch — không thêm quyền mới; recipe không mang quyền.
4. **Human approval:** plan-gate hiện có (bảng gates + marker CLI) — authenticated qua quy trình gate sẵn có.
5. **Policy Engine:** ngoài scope R2.0; [PLAN] gate là chốt duyệt duy nhất.
6. **Secrets:** recipe inputs không chứa secret; PM không đặt secret vào inputs json.
7. **Side effects:** log = roomLine + recipe_step_runs; retry/cancel/reconcile ngoài scope R2.0.
8. **Cancellation/timeout/failure:** failure → escalate [HỎI] + status `failed`; cancel/timeout ngoài scope R2.0.

Validation không bao giờ là authorization — gate [PLAN] là authorization.

## 9. PM surface

- PM là pane Claude trong room với Bash → gọi CLI bin mới `recipe-run` (kit team-chat
  bin layout hiện có, node script). Chạy background + caffeinate cho run dài
  (memory: caffeinate-for-long-background-jobs).
- PM skill/charter mô tả: match recipe theo intent từ `catalog list`, chuẩn bị inputs
  theo schema, bắt buộc [PLAN] gate trước run, poll room không poll DB trực tiếp.
- PM không parse YAML tự do — engine làm mọi diễn giải.

## 10. Kiểm thử

1. **Unit — r0-runner:** sequence thực thi đúng thứ tự; interpolation `$input`/`$node`
   đúng; unsupported node → `UNSUPPORTED_AT_RUNTIME` trước step đầu; human_gate pause
   và resume; checkpoint/resume bỏ qua bước done; seat rỗng → escalate.
2. **Unit — charter resolution:** vai thiếu seat → fail-loud; seat bận → xếp hàng.
3. **Contract guard:** runner chỉ import từ `src/main/recipes/index.ts` public API;
   không sửa contract test hiện có.
4. **Smoke:** 1 recipe 2-step (inspect → implement stub) chạy end-to-end với fake
   dispatch seam trong test; với bin thật thì dùng recipe pilot + room thật khi owner yêu cầu.
5. Baseline so sạch: suite recipe hiện có 22/22 phải giữ xanh.

## 11. Ngoài scope R2.0

- `parallel` / `repeat` / `watch` runtime (mở rộng sau, charter nhiều seat đã chuẩn bị sẵn).
- Project/user recipe sources (chỉ bundled).
- Cancel, timeout, retry, Policy Engine.
- UI/API mới ngoài CLI bin.
- Đổi bất kỳ thứ gì trong R0 contract/schema/catalog.

## 12. Rủi ro

| Rủi ro                        | Giảm                                                                               |
| ----------------------------- | ---------------------------------------------------------------------------------- |
| Hai hệ recipe gây nhầm import | Runner R0 chỉ import public API R0; test guard                                     |
| Run dài treo CLI process      | caffeinate + checkpoint DB; chết process → resume từ checkpoint                    |
| Charter drift với bot thật    | Validate seat tồn tại trong REG trước run đầu                                      |
| Gate receipt trôi khỏi last-5 | Memory rule: re-emit resolve_gate idempotent; runner poll lifecycle tin trong room |
