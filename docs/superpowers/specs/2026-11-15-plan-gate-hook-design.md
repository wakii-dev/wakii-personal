# HOI-56 (đề xuất) — Plan-gate DB cứng: hook chặn ghi file code khi chưa có gate approved

Ngày: 15/11 2026 · CEO duyệt hướng A trong phiên brainstorm team-chat
Nguồn: lane trốn gate (PR #187 không [PLAN]) + lane bỏ [PLAN] (spec-file đè vai plan)

## Mục tiêu

Mọi lane worker PHẢI có plan-gate approved trong DB trước khi ghi file code. Enforcement ở máy (hook đọc DB) — không tin room, lane ngoài không có task id thì bị chặn luôn.

## Thiết kế

### 1. Plan-gate trong DB (tái dùng cơ chế gates hiện có)

- Worker tạo gate: `team-chat plan "<files sẽ đụng> | <test sẽ chạy> | <thời gian ước lượng>" --channel <room>` (bin `plan` đã tồn tại — mở rộng: ghi gate row + tin [PLAN] vào room).
- Gate approved: captain/CEO `team-orch gate-resolve --plan` (đã có) → gate row trạng thái approved.
- Fix nhỏ fast-track: plan 1 dòng, captain duyệt tức thì — vẫn qua gate để vào ledger.

### 2. Hook PostToolUse chặn ghi file (extension của kit/bin/hook-post-tool-use)

- Kích hoạt trên Write|Edit. Logic quyết định tách hàm thuần (test bằng pattern extractFn + vm.Script):
  - Đọc env pane (ORCA_PANE_KEY / task id từ hook payload).
  - Tra DB: pane này có dispatch/task đang chạy VÀ plan-gate approved chưa?
  - File code (.ts .tsx .mjs .js .cjs .json .swift .rs .py …) + chưa approved → BLOCK, trả message chỉ dẫn: "Chạy `team-chat plan …` rồi chờ gate approved".
  - CHO PHÉP không cần gate: file test (`*.test.*`, `*.spec.*`), docs (.md), file .wakii, file trong /tmp — phục vụ TDD (test trước) và ghi evidence.
  - Không có env task (session ngoài team) → BLOCK file code (mặc định an toàn), message kèm lý do rõ.
- Fail-safe: DB lỗi khi đọc → BLOCK + message lỗi (fail-loud, không fail-open — an toàn đè lên tiện).

### 3. Phân loại file — bảng 1 nơi duy nhất

- `isCodeFile(path)` xuất từ 1 module (extension list + rules), hook + test cùng import. Danh sách extension giữ trong 1 const, dễ mở rộng.

### 4. Hiển thị

- Gate tạo/approved → tin room [PLAN]/[PLAN-CLOSED] như hiện tại (panel render card duyệt).
- Block message kèm gate id để captain đối chiếu nhanh.

## Test

- Hook decision fn: unit test — code file chặn khi chưa approved, cho phép khi approved; test/docs/tmp luôn cho phép; DB lỗi → block.
- Gate lifecycle: team-db test — plan→approved; gate theo task/pane đúng mapping.
- E2E tay: dispatch 1 lane thật không tạo gate → thử Edit file code → bị block với message đúng.

## DoD

- Worker không có gate → không ghi được file code (bằng chứng block message).
- Lane ngoài (không task id) bị chặn file code.
- Test/docs không bị chặn nhầm; suite kit xanh trừ baseline validate-wakii.
- Hook không làm chậm Write/Edit hợp lệ (<50ms overhead).

## Phạm vi KHÔNG làm

- Không đụng transitionTicket/autonomy poll; không đổi bin send/done; không migrate bảng tickets.
