---
paths:
  - 'team-ops/**'
  - 'stall-watch'
---

# Stall Watch — chống task treo (team-ops)

> Nguồn: CEO liệt kê lỗi production #1 (29/11): bot stall không có cơ chế giải quyết → task treo In progress.

1. MỌI dispatch phải có deadline-wait: captain tạo automation --once --by (45' mặc định, việc lớn 2-4h) nhắc kiểm thực tế khi hết hạn — xong rồi thì đóng, chưa xong mà còn working thì gia hạn, stall thì vào điều 3.
2. Thang tự giải quyết khi stall: (a) nhắc bot trong room → (b) 15' không phản hồi: thu hồi việc theo crew-recovery (harvest + dọn), item chuyển Waiting/Blocked KÈM LÝ DO — CẤM item ở lại In progress vô thời hạn → (c) việc quan trọng: captain re-dispatch bot khác.
3. Điểm chết cấm: item In progress mà KHÔNG có bot nào đang chạy thật (`orca worktree ps` xác nhận) = vi phạm — gặp là sửa ngay.
4. Sweep-on-wake: captain bị đánh thức vì lý do gì cũng quét `orca worktree ps` một lượt; stall lặp 2 lần cùng bot → leo thang CEO.
5. Look-around Orca (2h/lần) là lớp quét độc lập với captain — giữ bật, không tắt khi refactor.

Ví dụ:

- WRONG: dispatch weaver xong, item ở In progress, không ai hẹn giờ kiểm — bot chết thì item treo vô hạn.
- CORRECT: dispatch + automation --once --by 45m; hết hạn → check git/worktree ps: xong thì đóng item, working thì gia hạn, stall thì nhắc trong room → 15' nữa không phản hồi thì crew-recovery + item về Waiting kèm lý do.
