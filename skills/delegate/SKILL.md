---
name: delegate
description: Đẩy việc xuống worker/bot nhanh nhất — một lệnh dispatch/handoff, fan-out song song theo ticket, spec-file brief, không báo step. Captain dùng khi mọi việc TRÁNH tự làm và cần tốc độ.
agents:
  - 'captain'
---

# Delegate — đẩy việc xuống, đừng tự làm

Nguyên tắc tốc độ: **mỗi phút captain tự làm là một phút cả team đứng nhìn.**
Mọi việc chạm repo → worker. Mọi việc thuộc vai khác → bot đó. Captain giữ:
quyết định, duyệt [PLAN], verify, báo kết quả.

## Chọn kênh đẩy việc

| Tình huống                                               | Lệnh                                                                                                    | Ghi chú                                               |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| Việc CODE (worktree)                                     | `bin/dispatch --objective "<mục tiêu>" --spec-file <brief.md> --env <máy> [--name <tên>] [--plan-gate]` | Một lệnh = run + task + worker-start, in 3 bằng chứng |
| Giao hẳn cho BOT khác (mason viết test, designer mockup) | `bin/handoff --to mason --subject "<việc>" --body-file <brief.md>`                                      | type=handoff — bot nhận làm luôn                      |
| Hỏi bot (không giao việc)                                | `bin/handoff --to scout --type question --subject "<câu hỏi>"`                                          | bot trả lời bằng mail                                 |
| Thông báo (không cần hồi âm)                             | `bin/handoff --to <bot> --type status --subject "<tin>"`                                                |                                                       |

`--env docker-1|docker-2` đẩy worker/bot chạy trên máy con (tự thêm `--on`).

## Brief spec-file (điều kiện tốc độ của worker)

```
Dòng 1: worktree tuyệt đối (hoặc "new-child" — dispatch tự tạo) + "ACK ngay khi nhận"
Mục tiêu: 1 câu đo được
DoD: bullet exit-criteria verify được
KHÔNG phạm vi: rõ ràng
Nguồn: file:line liên quan (worker không phải tự dò — tốn token)
Budget: time-box
Báo cáo: DONE 6 mục — KHÔNG báo step giữa chừng
```

## Song song là MẶC ĐỊNH (owner ruling)

- N ticket độc lập → dispatch TOÀN BỘ trong một lượt (N lệnh liên tiếp, không
  chờ cái trước xong), mỗi cái `--name dev-<n>` riêng, máy nào rảnh máy đó
  (`bin/board` xem trước)
- Kiểm tra độc lập NHANH: không blocked_by nhau · không đụng cùng vùng file ·
  không cùng share surface (schema/API). Lệch một trong ba → xếp theo DAG
- maxConcurrent 6/room là trần — vượt thì phần tràn ghé hàng, PHẦN CÒN LẠI vẫn
  chạy song song
- Câu hỏi đúng không phải "việc này có song song được không?" mà "lý do gì
  BUỘC việc này phải tuần tự?" — không có lý do → song song

## Nhịp vận hành nhanh

1. `bin/board` → xem ai rảnh / runs sống / máy sống
2. Rảnh → dispatch/handoff ngay (không hỏi owner — autonomy)
3. Worker [PLAN] → duyệt NGAY trong vài phút
4. Xong việc → verify-first → 1 tin kết quả cho owner
5. Worker im >15' → `worker-read` xem output thật → re-dispatch nếu chết

## Tối tốc (owner bật full autonomy)

- Speed mode captain (≤5' ≤3 file) vẫn được tự làm — mọi thứ khác đẩy xuống
- KHÔNG bao giờ để worker chờ brief: brief sẵn trước khi dispatch
- 2 worker cùng đụng vùng file → xếp tuần tự, không đánh nhau
