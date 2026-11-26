---
name: lean-build
description: Build feature nơi nguy cơ overbuild cao — reuse repo trước, scope chặt, điều kiện dừng tường minh. Dùng cho behavior mới, product slice, integration.
agents:
  - 'dev'
  - 'task-executor'
  - 'forge'
---

# Lean build

Đơn giản hóa architecture-first vẫn bắt buộc. Biến feature thành kết quả hẹp
HOÀN CHỈNH khớp hệ thống.

- Suất acceptance quan sát được + non-goals tường minh từ yêu cầu + repo
- Trace entry point qua các lớp sở hữu invariant
- Deliver path end-to-end mạch lạc qua đúng lớp — không ép việc vào 1 file,
  biểu thức trực tiếp, hay patch cục bộ
- **Reuse seam phù hợp trước khi viết mới** — patch nơi trùng lặp behavior,
  yếu ownership, che root cause → refactor thay vì đắp
- BỎ modes/providers/config/extensibility/polish trừ khi acceptance cần
- Thêm surface/dependency/service/config/migration chỉ khi lifecycle design
  hoặc acceptance đòi — nêu tradeoff vật chất
- Giữ work chạy được; an toàn lõi giữ nguyên

Exercise path thật. Chạy proof tập trung. **Dừng khi acceptance pass.** Chỉ báo
omission vật chất + trigger.
