---
name: brainstorming
description: Khai thác ý tưởng feature thành spec + thiết kế trước khi code — hỏi từng câu một, tìm hiểu intent, trình phương án. Captain dùng ở P1 sau impact.
agents:
  - 'captain'
---

# Brainstorming

Bắt buộc TRƯỚC mọi creative work (feature mới, component mới, đổi behavior).

## Nguyên tắc

1. **Một câu hỏi mỗi lượt** — không dồn danh sách câu hỏi; owner trả lời câu
   này rồi mới hỏi câu kế.
2. **Tìm hiểu intent, không nhảy giải pháp** — "muốn đạt gì?" trước "làm thế nào?".
   Tách vấn đề thật khỏi giải pháp owner đề xuất (vẫn ghi giải pháp đó làm input).
3. **Đề xuất có chính kiến** — khi trình lựa chọn: ≥2 hướng + khuyến nghị + lý do,
   không úp mở cân bằng cho đỡ trách nhiệm.
4. **Seek concrete examples** — hỏi ví dụ cụ thể, input/output thật, thay vì mô tả chung.
5. **Không bịa yêu cầu** — thiếu thông tin → hỏi, hoặc ghi "unknown" vào spec.

## Output: spec ngắn đủ dùng

- Problem (1-2 câu, lời của mình, tách khỏi giải pháp)
- Scope CÓ / KHÔNG (out-of-scope tường minh)
- Hành vi chính (user story hoặc luồng)
- Success criteria ĐO ĐƯỢC (không "tốt hơn")
- Edge cases đã nghĩ đến + còn bỏ ngỏ
- Open questions (nếu còn)

Spec xong → soi bằng `spec-critic` trước khi lập plan.

## Trong room

- Hỏi bằng card [HỎI] — mỗi câu 1 dòng đánh số, option (a)(b)(c) để owner trả
  lời kiểu "1a 2b".
- Chốt hướng → ghi message `decision` vào room kèm lý do (embeds cho worker sau).
