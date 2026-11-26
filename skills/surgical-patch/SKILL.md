---
name: surgical-patch
description: Fix bug / đổi behavior nhỏ ở lớp hẹp nhất có trách nhiệm. Dùng khi cần regression proof, giữ nguyên behavior xung quanh, test đúng phạm vi task.
agents:
  - 'dev'
  - 'task-executor'
---

# Surgical patch

Tái tạo failure trước khi sửa (khi kinh tế); không thì giữ evidence mạnh nhất
có được.

- Trace triệu chứng về cơ chế CHỦ SỞ HỮU behavior sai — sửa ở lớp đó, không phải
  lớp tiện tay
- Giữ nguyên behavior liên quan và thay đổi của user khác
- Tránh cleanup, rename, trừu tượng hóa ngoài phạm vi fix
- Chỉ thêm regression proof liên quan task
- Drive-by edit = vi phạm scope — warden/reviewer flag P1

Chạy proof tập trung + gate gần nhất bị ảnh hưởng. **Dừng khi bug đã fix và
regression proof pass.**
