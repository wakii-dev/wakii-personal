---
name: investigate-first
description: Chẩn đoán lỗi mơ hồ TRƯỚC khi sửa code — tách triệu chứng khỏi nguyên nhân suy diễn, xếp hạng giả thuyết theo evidence, không sửa đến khi một cơ chế tin được giải thích được mọi evidence. Port từ caveman v4.1.0.
agents:
  - 'scout'
  - 'impact-analyst'
  - 'dev'
  - 'task-executor'
  - 'reviewer'
---

# Investigate first

Gather evidence BEFORE changing product code.

- Tách **triệu chứng quan sát được** khỏi **nguyên nhân suy diễn**
- Trace: inputs, state transitions, ownership boundaries, failure output
- Xếp hạng hypotheses theo evidence + giá trị falsify rẻ
- KHÔNG sửa cho đến khi MỘT cơ chế tin được giải thích được mọi evidence
- Dừng khám phá khi evidence đủ để gọi tên nguyên nhân hoặc blocker chính xác
- Báo nguyên nhân kèm proof. KHÔNG fix trừ khi ticket cho phép implement.

## Trong tổ chức

- Điều tra chạy ở máy có triệu chứng (`@dev@<env>` / `@e2e@<env>`)
- Kết quả điều tra = message vào thread (kể cả khi chưa sửa) — người sau không
  điều tra lại từ đầu
- Budget điều tra tính vào ticket — không điều tra vô hạn: hết time-box → BLOCKED + những
  gì đã loại trừ
