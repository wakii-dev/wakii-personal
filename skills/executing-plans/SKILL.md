---
name: executing-plans
description: Thi công plan từng ticket theo DAG — dispatch đúng thứ tự, [PLAN] gate, DONE 3 phần, verify-first, không mở ticket kế khi chưa verify. Captain dùng ở P4.
agents:
  - 'captain'
---

# Executing plans

## Vòng lặp mỗi ticket (đúng thứ tự)

```
ticket sẵn sàng (blocked_by đã done) → dispatch-brief (3 bằng chứng)
→ worker [PLAN] → captain duyệt gate → code (TDD với acceptance test của mason)
→ DONE 3 phần → @reviewer review độc lập → warden gate → captain verify DoD
→ harvest + cleanup worktree → ticket done → ledger
```

## Luật

1. **Theo DAG, song song tối đa** — mọi ticket KHÔNG bị chặn dispatch CÙNG LÚC
   trong một lượt (owner ruling: song song là mặc định); chỉ chờ khi `blocked_by`
   thật. Phát hiện cạnh giả (B thực sự không cần A) → sửa DAG trong room, không
   âm thầm tuần tự hoá.
2. **Một ticket một worker** — không ghép; worker đặt tên theo ticket (dev-1, dev-2).
3. **[PLAN] gate bắt buộc** — worker chưa được duyệt plan thì chưa được sửa file.
4. **Verify-first** — DONE chưa verify (captain TỰ CHẠY DoD) → không dispatch kế.
5. **BLOCKED xử lý ngay** — worker kẹt 15' → captain can thiệp (ép hướng /
   đổi cách / thêm info); block×3 cùng cách → mở lại plan.
6. **Deviation về room** — worker lệch spec → khai ④ trong DONE; captain quyết
   trả lại hay chấp nhận + cập nhật spec.
7. **Cleanup-on-done** — worktree xong việc là xoá, không để xác.
8. **Budget theo dõi** — time cạn ~10% còn lại worker phải báo; captain quyết
   gia hạn (owner duyệt nếu qua ngưỡng tiền) hay thu về.

## Khi plan vỡ giữa chừng

- Spec sai được phát hiện ở P4 → DỪNG dispatch liên quan → mở lại phase spec
  (không vá chằng chịt) → ledger ghi nguyên nhân.
- DAG sai → sửa DAG + re-plan-critic các cạnh mới, KHÔNG dispatch mò.
