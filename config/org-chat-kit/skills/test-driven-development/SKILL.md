---
name: test-driven-development
description: Chu trình RED → GREEN → REFACTOR cho dev/mason — test của mason là hợp đồng; test đỏ vì thiếu implementation, không phải vì infra sai.
agents:
  - 'mason'
  - 'dev'
  - 'task-executor'
---

# Test-driven development

1. **RED**: chạy acceptance test (mason viết từ DoD spec) — phải ĐỎ. Đỏ vì THIẾU
   IMPLEMENTATION chứ không phải infra sai (thiếu setup, sai alias, globals).
   Phân biệt: chạy 1 test trên baseline cũ — nếu cũng đỏ = infra, trả lại mason.
2. **GREEN**: code lượng TỐI THIỂU cho test xanh. Không code trước đoán nhu cầu
   tương lai (lean-build).
3. **REFACTOR**: dọn trong khi test còn xanh — mỗi bước refactor chạy lại test.

## Luật

- Không viết implementation code khi chưa có test đỏ cho hành vi đó
- Test KHÔNG weaken assertion để cho pass — test sai vì spec sai → báo captain,
  không sửa test ngầm
- Test deterministic: không sleep tùy hứng, không phụ thuộc thứ tự/mạng
- Test BEHAVIOR (Arrange-Act-Assert), không test implementation
- Bug fix: viết test tái tạo bug TRƯỚC (cũ đỏ) → fix (mới xanh) — test pass cả
  hai phía = tautology, warden bắt
- Trong org: acceptance tests của ticket là hợp đồng — worker không tự bịa
  chuẩn riêng khi thiếu test, báo captain cho mason bổ sung
