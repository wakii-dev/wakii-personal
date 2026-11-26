---
name: writing-plans
description: Biến spec thành plan + ticket DAG (blocked_by) có exit criteria verify được — granularity 30/240 phút, critical path nêu rõ. Captain dùng ở P3.
agents:
  - 'captain'
---

# Writing plans

Có spec rồi mới lập plan. Plan là hợp đồng thi công: ai làm gì, theo thứ tự nào,
biết thế nào là xong.

## Khuôn plan

1. **Goal một câu đo được** + out-of-scope kế thừa từ spec
2. **Tickets** — mỗi ticket:
   - Title mệnh lệnh + spec slice nó implement (tham chiếu mục spec)
   - Exit criteria: tín hiệu "xong" VERIFY ĐƯỢC (test xanh / lệnh PASS / số liệu)
     — "implement X" thiếu "X pass test Y" là chưa xong
   - Exit criteria rỗng = ticket chưa lập xong
   - Role worker (@dev@env, @mason@env...) + budget đề xuất
3. **DAG**: `blocked_by` giữa ticket — cạnh phải NÊN artifact nào chảy
   ("B cần schema A tạo"); cạnh không tên artifact = ứng viên dependency giả
4. **Critical path** nêu rõ + ước lượng kèm assumption (bi quan > 2× lạc quan
   → thêm spike/discovery ticket TRƯỚC)
5. **Granularity 30/240 phút**: <30' gộp với anh em; >240' tách tiếp
6. **Song song an toàn**: 2 ticket độc lập không đụng cùng file — đụng thì
   queue tuần tự hoặc tách vùng file

## Trình tự

Plan xong → `@plan-critic` soi DAG (missing task, cạnh sai, over/under-parallel,
granularity) → verdict PROCEED mới dispatch. Plan đăng vào room làm embed —
worker vào thread đọc trước khi nhận ticket.

## Cấm

- Plan không dẫn nguồn (mục spec nào, file:line nào)
- Ticket đa concern khó revert
- Dependency chặn song song mà không có artifact thật
- Exit criteria là mô tả ("đã implement") thay vì kiểm được ("test X xanh")
