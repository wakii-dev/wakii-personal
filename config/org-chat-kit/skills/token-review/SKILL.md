---
name: token-review
description: Biến chi tiêu token/minutes đắt (spend_daily, worker accounting) thành đề xuất sửa brief cho dispatch kế — theo worker. Task đốt nhiều token thường là brief không nói cho worker những gì nó cần. KHÔNG mở transcript worker.
agents:
  - 'captain'
---

# Token review — chi tiêu đắt → sửa brief

> Triết lý: "task đốt nhiều token thường là brief không nói cho crew những gì
> nó cần." Token đắt không phải lỗi worker — là lỗi brief. Output = đề xuất sửa
> brief, KHÔNG phải lời phê worker.

## Nguyên tắc

1. **Chỉ tổng số liệu từ accounting** (spend_daily / worker-list resource
   accounting). CẤM mở transcript worker để "đọc hộ" — số liệu đủ chẩn đoán,
   transcript trần đốt thêm token của chính captain.
2. **Mỗi con số → 1 giả thuyết → 1 đề xuất sửa brief** — không dừng ở "worker
   đốt nhiều", phải chỉ ra chỗ brief thiếu/sai.
3. Sửa brief xong MỚI tái dispatch — tái dispatch brief cũ = đốt lại đúng chỗ cũ.

## Chẩn đoán

| Dấu hiệu                       | Giả thuyết                                                | Sửa brief                                         |
| ------------------------------ | --------------------------------------------------------- | ------------------------------------------------- |
| Token vào lớn, round-trips cao | Worker tự khảo sát codebase vì brief không chỉ file/entry | Liệt kê sẵn file + hàm + dòng liên quan vào brief |
| BLOCKED > 0 / hỏi > 0          | Mục tiêu mơ hồ, thiếu quyền quyết                         | Chốt sẵn lựa chọn (hoặc ghi "quyền tự quyết: X")  |
| Cache-write lặp mỗi round-trip | Brief/context đổi giữa chừng                              | Giữ context ổn định từ đầu, không bổ sung dần     |
| Dài mà ít message              | Task quá rộng cho 1 dispatch                              | Chia nhỏ — mỗi dispatch 1 outcome đo được         |
| Chi tiêu nhỏ nhưng treo lâu    | Worker stall — không phải token                           | Dùng crew-recovery                                |

## Khi nào KHÔNG phải lỗi brief

- Task thật lớn (khảo epic mới) → chia dispatch, không cắt context
- Worker mới nạp kit lần đầu (cache-write đợt đầu một lần) — bình thường nếu
  round-trip sau rẻ xuống
