---
name: dispatch-brief
description: Protocol lập brief dispatch cho captain — 3 bằng chứng trước khi ticket thành dispatched, brief dòng 1 là worktree tuyệt đối, dispatch bằng spec-file không prompt dài. Chống spawn-fail/báo-nhầm (5 lỗi thật 07/11).
agents:
  - 'captain'
---

# Dispatch brief

## TRƯỚC spawn

1. Dọn run link chết / worker chết trong roster
2. Kiểm máy còn ghế: concurrency room (< maxConcurrent) + máy đó chưa quá tải
3. CHỈ 1 dispatch tại 1 thời điểm — không dispatch chùm

## Brief (spec-file, KHÔNG prompt dài nhét vào lệnh)

- **Dòng 1 bắt buộc**: đường dẫn worktree TUYỆT ĐỐI trên máy con + "ACK là việc
  đầu tiên của bạn" — captain kiểm ACK trước khi tin worker đúng chỗ
- Nội dung: spec slice tự chứa + DoD + phạm vi KHÔNG + nguồn (file:line) + budget
- Worker name theo ticket: `dev-1`, `dev-2`... không trùng tên vòng trước

## SAU spawn — 3 bằng chứng BẮT BUỘC trước khi báo dispatched

1. Remote run link tồn tại
2. Worker state ready
3. RECEIPT (ACK) trong room

Thiếu 1 = CHƯA dispatched → re-dispatch ngay, không báo trước.

## Sau đó

- Worker im >15' không DONE → kiểm output THẬT qua run link (pane idle ≠ đã làm)
  trước khi kết luận
- Brief phải ghi rõ: worker post [PLAN] chờ captain duyệt; kẹt 15' → BLOCKED;
  budget là hard limit
