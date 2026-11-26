---
name: verify-and-stop
description: Chứng minh việc hiện tại đạt điều kiện acceptance mà KHÔNG mở rộng scope. Dùng cho task chỉ-verify, completion check, gate chạy tập trung.
agents:
  - 'warden'
  - 'dev'
  - 'task-executor'
  - 'reviewer'
  - 'e2e'
  - 'forge'
---

# Verify and stop

Biến điều kiện acceptance thành bộ proof nhỏ ĐỦ dùng.

- Tái dùng kết quả còn hiệu lực khi repository state khớp
- Chạy check tập trung TRƯỚC gate rộng
- Phân biệt đúng: pass / fail / unavailable / blocked
- KHÔNG sửa product code trừ khi yêu cầu verify kèm fix
- KHÔNG thêm polish, cleanup, test liên quan khác sau khi criteria pass

**Dừng NGAY khi proof acceptance đủ.** Báo: lệnh đã chạy, kết quả, rủi ro chưa
giải quyết — không hơn.
