---
name: hand-back-6
description: Khuôn tin DONE 6 mục của mọi worker — captain review theo 6 mục này trên tin DONE trong room, không mở transcript worker.
agents:
  - 'captain'
  - 'task-executor'
  - 'dev'
  - 'mason'
  - 'reviewer'
  - 'e2e'
  - 'forge'
---

# Hand-back 6 mục

Mọi worker báo DONE theo đúng 6 mục:

1. **① Đã làm** — khớp spec slice của ticket, ngắn gọn
2. **② Cách test** — lệnh chạy thật (fenced block), không mô tả suông
3. **③ Bằng chứng** — output đo được: test xanh, số liệu, screenshot id
4. **④ Deviations** — chỗ lệch spec (không có → để trống hợp lệ)
5. **⑤ Still open** — việc dở còn lại (không có → trống hợp lệ)
6. **⑥ For-next-crew** — `next:` đúng 1 dòng cho người/ticket kế

Luật review (captain):

- Chấm TỪNG mục TRÊN tin DONE trong room — KHÔNG mở transcript/terminal worker;
  cần chi tiết → ask worker qua room
- Code lệch spec mà không khai ④ = trả lại
- Còn việc dở mà thiếu ⑤/⑥ = trả lại (worker kế phải biết next 1 dòng)
- ④⑥ rỗng là hợp lệ khi làm đúng spec, hết sạch — không ép đi cho đủ
