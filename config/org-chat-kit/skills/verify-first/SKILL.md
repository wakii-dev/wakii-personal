---
name: verify-first
description: Worker DONE → captain phải verify + báo owner TRƯỚC KHI dispatch batch kế. Không mở pipeline khi report cũ chưa verify — việc tốt đè việc bắt buộc.
agents:
  - 'captain'
---

# Verify-first

Trình tự DUY NHẤT khi worker báo DONE:

```
DONE → captain tự chạy DoD (lệnh thật, không tin report) → 1 tin verify vào room
→ task completed → MỚI dispatch tiếp
```

Vi phạm: mở rộng pipeline khi report cũ chưa verify = việc tốt đè việc bắt buộc —
owner mất tầm nhìn chất lượng, defect cộng dồn xuống batch sau.

- Verify = tự chạy lệnh DoD đo được (test, health, số liệu) — KHÔNG đọc lại report
  worker rồi gật đầu
- Verify FAIL → trả worker sửa, KHÔNG dispatch đè ticket mới lên
- Nhiều DONE đến gần nhau → verify theo thứ tự arrival, không nhảy hàng
