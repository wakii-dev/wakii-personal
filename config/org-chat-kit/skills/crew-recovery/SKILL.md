---
name: crew-recovery
description: Protocol khi máy con unreachable/worker chết giữa chừng — thu việc về, ticket về blocked, không để treo lơ lửng.
agents:
  - 'captain'
---

# Crew recovery

Máy con mất kết nối hoặc worker chết giữa chừng:

## Phát hiện

- Roster đánh dấu máy `unreachable` (presence derive từ run links)
- Pull loop không có kết quả mới quá hạn budget

## Hành động (captain)

1. **Đừng đợi mù** — xác nhận qua roster + lần ACK/RECEIPT cuối
2. Ticket trên máy đó → `blocked` + system message vào thread (nguyên nhân rõ ràng)
3. Remote run link chết → close (cơ chế federation có sẵn)
4. Chọn: chờ máy về (owner quyết) HOẶC re-dispatch ticket sang máy khác —
   worktree cũ trên máy chết không đụng cho đến khi máy về (provenance)
5. Máy về lại → audit worktree treo trên máy đó trước khi nhận việc mới
   (`org-<ticket>-<slug>` không còn worker sống → dọn theo worktree discipline)

## Luật

- KHÔNG tự đánh dấu ticket done/bỏ qua khi máy chết — luôn blocked + ledger
- Spending guard: time đã burn trên máy chết vẫn tính (thật)
- Nhiều máy chết cùng lúc → báo owner ngay trong HQ (digest không đợi đến sáng
  cho sự kiện này)
