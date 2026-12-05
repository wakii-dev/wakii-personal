# Recipes — workflow chuẩn hoá wakii-hq (mô hình Kiro v3, adapt)

4 recipe chuẩn của team, đặt tại `rules/team-ops/recipes/*.workflow.yaml`. Bot nhận việc
đọc recipe như đọc brief — chạy đúng step tree, không tự diễn giải. Dispatcher handoff
gắn kèm recipe path vào spec.

## Mapping Kiro v3 → wakii-hq

| Kiro v3                                  | wakii-hq                                                                |
| ---------------------------------------- | ----------------------------------------------------------------------- |
| `.kiro/workflows/*.yaml`                 | `rules/team-ops/recipes/*.workflow.yaml` (tầng repo — mặc định cả team) |
| Tầng user/account/room                   | Room = team-chat kv per room; Bot = home bot config (lắp sau pilot)     |
| step (agent/session riêng)               | 1 step = 1 bot vai (smith/weaver/forge/mason/warden/scout/bug-hunter)   |
| sequence                                 | steps chạy tuần tự mặc định                                             |
| parallel + joinPolicy                    | warden verify song song với CI (khi có); hiện tuần tự                   |
| repeat + maxIterations + onMaxIterations | vòng tự chữa ≤3 (escalate-blocked), warden ≤2 vòng fix                  |
| watch (poll external)                    | build watcher forge (load-gate), dev-autosync 30'                       |
| `{{step-id.output}}` handoff templates   | output bước trước inject input bước sau (ghi trong spec handoff)        |
| stop conditions (containsText)           | exitCondition containsText "APPROVED" (warden verdict)                  |
| plan preview trước chạy                  | spec đăng room trước khi code (W1)                                      |
| checkpointed runs                        | structured run engine (`run_<id>`) — forge chứng minh run_282b5bbe9919  |
| bundled recipes                          | fallback khi không có tầng nào (tương lai, đi kèm app)                  |

## 4 recipe

| Recipe             | Dùng khi                     | Chuỗi                                                   |
| ------------------ | ---------------------------- | ------------------------------------------------------- |
| `fix-pipeline`     | sửa 1 bug thật               | investigate → fix → verify(≤3) → merge-build            |
| `feature-pipeline` | feature nhỏ/vừa              | spec → implement(≤3, test-first) → warden → merge-build |
| `investigate`      | trả lời "tại sao/что xảy ra" | scout → deepen (read-only, không sửa)                   |
| `qa-sweep`         | quét vùng thành backlog      | sweep → backlog items                                   |

## Phạm vi (điều chỉnh khả thi 29/11)

Tầng 1 (như trên) = **chuẩn brief cấu trúc hoá** — bots đọc recipe làm theo, dispatcher gắn
path vào spec. KHÔNG phải workflow engine chạy tự động: engine Orca hiện chỉ có single-task
structured runs; multi-node graph (repeat/parallel/watch chạy tự động) là backlog lớn,
cần spec + impact chuẩn trước khi dựng.
