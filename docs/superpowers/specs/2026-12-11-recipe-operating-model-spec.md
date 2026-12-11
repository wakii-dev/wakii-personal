# Recipe Operating Model trên Group Bots — Spec (R2.1)

- **Ngày:** 2026-12-11 (brainstorm 09–11/12, owner chốt từng câu)
- **Nền:** design R2.0 `2026-12-09-bot-group-recipe-integration-design.md` + runner đã implement trên `features/embedded-recipe-r0` (head `93cd18891cd`, 71/71 test)
- **Trạng thái:** spec đã soi (mục "Tự soi"), chờ duyệt → lập plan R2.1

## Problem

Runner recipe R2.0 chạy được về mặt máy (CLI `orca recipe`, seam team-orch/team-chat, checkpoint DB) nhưng chưa có lớp vận hành trên group bots: chưa ai chọn/chạy recipe trong room, output và hồi phục chưa có nơi về chuẩn, và 3 loại task mục tiêu chưa có đường đi thống nhất.

## Quyết định (8)

| #   | Chủ đề        | Chốt                                                                                                                                                  |
| --- | ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Phạm vi task  | quick-fix + investigation + vòng định kỳ (định kỳ kéo theo R2.1)                                                                                      |
| 2   | PM nhận diện  | 2 pha: invocation tường minh (pilot) → catalog tự mô tả + skill PM generic; **bỏ** brief tĩnh từng group                                              |
| 3   | DONE → output | fenced block ` ```recipe-output {json theo ports} ``` ` ưu tiên parse, fallback text nguyên khối gán mọi port                                         |
| 4   | Room UX       | tin ⚙ lifecycle giữ làm xương máy đọc (idempotent) + 1 card run cập nhật theo events cho owner; card thuộc R2.1                                       |
| 5   | Thư viện      | project-scope `.wakii/recipes/*.yaml` nạp `source: 'project'` từ worktree room, validate/hash bằng public API R0, qua PR; **cấm** room-scope trong DB |
| 6   | Ranh giới     | worker-start = ad-hoc nguyên tử · recipe = pattern gặp ≥2 lần (lần 3 đúc qua PR) · story-workflow nguyên trạng                                        |
| 7   | Hồi phục      | captain thấy [HỎI] → chờ owner trả lời trong room (bắt buộc) → sửa nguyên nhân (wake seat) → `recipe resume`; owner ghi đè tay được                   |
| 8   | Định kỳ       | autonomy-cron gọi `recipe-run` headless; [PLAN] **1 lần cho đăng ký lịch**; R2.1 mở runtime `repeat` (bounded 1–10); `watch` để R2.2+                 |

## Scope

**CÓ:** lớp vận hành — trigger & PM matching, hợp đồng DONE→outputs, UX room, thư viện project-scope, hồi phục blocked, routing output, lịch định kỳ — cùng hạng mục R2.1 trong lộ trình dưới.

**KHÔNG:** đổi R0 contract/schema/hash; `watch`/event-subscription runtime (R2.2+); Policy Engine; cancel/timeout/retry; UI mới ngoài card run; recipe room-scope trong DB; engine tích hợp Linear/mindii trực tiếp (tích hợp = một step trong recipe do bot làm — engine không mang quyền, không mang integration).

## Hành vi chính

- **Pilot (ngay, không cần code mới):** owner/captain gọi tên recipe → PM đóng gói inputs → [PLAN] gate → `recipe-run` nền (caffeinate) → ⚙ từng step → human_gate chờ plan-gate → checkpoint sau mỗi step settled → output cuối (fenced block) post room + row `recipe_runs`.
- **Ổn định:** PM generic đọc catalog tự mô tả, match intent theo task; lưỡng lự → [HỎI] kèm 2–3 recipe ứng viên.
- **Blocked:** [HỎI] (runId, stepId, lý do, state đã checkpoint) → owner trả lời room → captain sửa nguyên nhân → `recipe resume --run-id` từ checkpoint.
- **Định kỳ (R2.1):** owner duyệt [PLAN] đăng ký lịch 1 lần → cron → headless run → báo cáo vào room; human_gate bên trong recipe vẫn chờ duyệt từng lần.

## Success criteria (đo được)

1. Pilot: 1 run thật end-to-end trên room thật, ≥2 seat + 1 human_gate, 0 intervention ngoài gate duyệt.
2. PM generic: bộ 10 task mẫu, ≥8 chọn đúng recipe hoặc [HỎI] đúng; 0 trường hợp chọn-sai-chạy-liền.
3. Resume thật: 1 lần giết run giữa chừng → resume từ checkpoint, 0 step lặp.
4. Đúc khuôn: 1 pattern thật được đúc thành recipe project-scope qua PR sau khi đã làm tay ≥2 lần.
5. Chu kỳ: 1 recipe verify chạy 5 chu kỳ cron liên tiếp không can thiệp.
6. Regression: suite hiện 71/71 giữ xanh + test mới R2.1 xanh.

## Edge cases

**Đã nghĩ:** bot quên fenced block → fallback text (run không chết); recipe đổi giữa run → hash snapshot chốt, lệch thì `--force-hash`; seat chết giữa run → captain wake + resume (preflight chỉ check đầu run); gate receipt trôi khỏi last-5 → card + lifecycle idempotent `event_id`; room không worktree → fail-loud trước run; nhiều run song song cùng room chia seat → worker-start khóa 1-dispatch theo name, tự xếp hàng.

**Bỏ ngỏ (open):** khoá tuần tự tường minh từng-room có cần không; format cuối của skill PM generic; card run có cần nút hành động không; hiện thị gọn khi nhiều run song song khác seat.

## Tự soi (thay spec-critic)

1. Danh sách R2.1 dài — đã ép theo thứ tự giá trị; **Pilot 0 không cần hạng mục code nào**, không được blockade bởi R2.1.
2. Chạy song song cùng room đang dựa khóa seat ngầm — cần 1 test thật trước khi coi là an toàn (open).
3. Tiêu chí 2 phải dựng bộ 10 task mẫu trước khi đo, tránh tự đánh giá bằng cảm tính.

## Lộ trình R2.1 (thứ tự đề xuất)

0. **Pilot 0** — không cần code mới: build CLI + deploy shim `~/.claude/bin` + wake seat + charter + 1 run thật theo pha invocation tường minh.
1. DONE fenced-block parsing (nhỏ — 1 hàm parse trong seam + test).
2. Skill PM generic + viết lại `description` 2 pilot theo hướng tự mô tả (dùng field sẵn — **không** đụng schema R0).
3. Project-scope loader `.wakii/recipes/` (nạp thêm vào catalog, source `'project'`).
4. Captain resume duty ghi vào brief + journal (Quyết định 7).
5. Card run (UI room subscribe `recipe.lifecycle` events).
6. `repeat` runtime + đăng ký lịch qua autonomy-cron + policy [PLAN] 1 lần.
