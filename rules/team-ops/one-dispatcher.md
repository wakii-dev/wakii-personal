---
paths:
  - 'team-ops/**'
  - 'one-dispatcher'
---

# One Dispatcher — chống double-dispatch (team-ops)

> Nguồn: sự cố thật 29/11 — 2 session captain (Home + room) cùng dispatch item 6 cho weaver, trùng phạm vi.

1. MỘT item/chỉ một dispatcher: session nhận yêu cầu trực tiếp từ CEO mới được dispatch worker cho item đó; session khác chỉ đọc, theo dõi, tổng hợp.
2. Session captain muốn giao thêm cho item đang có dispatcher → gửi status cho dispatcher, không dispatch thẳng worker.
3. Trước khi dispatch, kiểm tra việc đã có worker chưa: `orca bot item show <n>` + `orca worktree ps` (worker cùng repo đang chạy = tham chiếu dispatcher hiện có).
4. Gặp trùng (đã xảy ra): chốt ranh giới writer/renderer hoặc hoán chuyển, ghi vào item ngay, không để 2 worker làm trùng phạm vi.

Ví dụ:

- WRONG: item 6 đang do session room dispatch cho weaver → session Home thấy thiếu mảnh FE → tự dispatch worker thứ 2 cùng phạm vi.
- CORRECT: session Home nhận thấy thiếu mảnh → gửi status cho dispatcher room ("thiếu X, em thấy nên thêm vào brief") → dispatcher đưa vào brief/bổ sung slice, 1 worker duy nhất.
